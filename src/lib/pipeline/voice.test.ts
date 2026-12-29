import { existsSync, promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ tmpRoot: "" }));

vi.mock("../store/paths", () => ({
  get CONTENT_ROOT() {
    return path.join(state.tmpRoot, "content");
  },
  resolveContentPath: (rel: string) => {
    if (!rel || rel.includes("\0")) throw new Error("Path must be a non-empty string.");
    const root = path.join(state.tmpRoot, "content");
    const abs = path.resolve(root, rel);
    const r = path.relative(root, abs);
    if (r === "" || r.startsWith("..") || path.isAbsolute(r)) {
      throw new Error(`Path is outside content/: ${rel}`);
    }
    return abs;
  },
}));

vi.mock("../gateway", () => ({
  callModel: vi.fn(),
  callJson: vi.fn(),
}));

import { callModel } from "../gateway";
import { UpstreamError } from "../http/errors";
import { ValidationError } from "./daily-actions";
import { generateVoiceProfile, readVoiceProfile, sanitizeVoicePii } from "./voice";

const mCallModel = vi.mocked(callModel);

const VALID_VOICE = [
  "# Voice",
  "",
  "## Tone",
  "- Direct, clear, practical.",
  "",
  "## Audience",
  "- Engineering and product leaders.",
  "",
  "## Sentence rules",
  "- Average sentence length: 8 to 12 words.",
  "- Contractions: yes.",
  "- Opening style: Bold one-line reframe.",
  "",
  "## Use these",
  "- The real bottleneck is",
  "",
  "## Never use",
  "- Emojis",
  "- Em dashes",
  "",
  "## Samples",
  '- "Teams automate the noisy step and ignore the slow intake."',
].join("\n");

beforeEach(async () => {
  state.tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), "postline-voice-"));
  await fs.mkdir(path.join(state.tmpRoot, "content"), { recursive: true });
  mCallModel.mockReset();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await fs.rm(state.tmpRoot, { recursive: true, force: true });
});

describe("voice profile generator", () => {
  it("readVoiceProfile returns exists: false when voice.md does not exist and never creates it", async () => {
    const out = await readVoiceProfile();
    expect(out).toEqual({ exists: false, content: "" });
    expect(existsSync(path.join(state.tmpRoot, "content", "voice.md"))).toBe(false);
  });

  it("readVoiceProfile returns exists: true and content when voice.md exists", async () => {
    await fs.writeFile(path.join(state.tmpRoot, "content", "voice.md"), VALID_VOICE, "utf8");
    const out = await readVoiceProfile();
    expect(out).toEqual({ exists: true, content: VALID_VOICE });
  });

  it("validates 3 to 5 non-empty samples", async () => {
    await expect(generateVoiceProfile(["only one", "two"])).rejects.toThrow(ValidationError);
    await expect(generateVoiceProfile(["a", "b", "c", "d", "e", "f"])).rejects.toThrow(ValidationError);
    await expect(generateVoiceProfile(["a", "  ", "c"])).rejects.toThrow(ValidationError);
    await expect(generateVoiceProfile(["a", "b", "x".repeat(5001)])).rejects.toThrow(ValidationError);
    expect(mCallModel).not.toHaveBeenCalled();
  });

  it("calls adapt task (not voice), strips fences, scrubs PII, and writes temp voice.md", async () => {
    mCallModel.mockResolvedValueOnce({
      text: `\`\`\`markdown\n${VALID_VOICE}\n- Contact me at alice@acme.example or https://acme.example or +1-555-234-5678\n\`\`\``,
      model: "test/adapt",
      usage: { promptTokens: 10, completionTokens: 20, totalTokens: 30 },
      attempts: ["test/adapt"],
    });

    const out = await generateVoiceProfile([
      "Sample one from alice@acme.example about workflows.",
      "Sample two with https://acme.example/blog.",
      "Sample three calling +1-555-234-5678 for review.",
    ]);

    expect(mCallModel).toHaveBeenCalledTimes(1);
    expect(mCallModel.mock.calls[0][0]).toBe("adapt");
    expect(out.ok).toBe(true);
    expect(out.path).toBe("voice.md");
    expect(out.content).not.toContain("alice@acme.example");
    expect(out.content).not.toContain("https://acme.example");
    expect(out.content).not.toContain("555-234-5678");
    expect(out.content).toContain("8 to 12 words");

    const onDisk = await fs.readFile(path.join(state.tmpRoot, "content", "voice.md"), "utf8");
    expect(onDisk).toBe(out.content);
  });

  it("reports a profile missing sections twice as an upstream failure and writes nothing", async () => {
    mCallModel.mockResolvedValue({
      text: "# Voice\nNo other sections.",
      model: "test/adapt",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/adapt"],
    });
    await expect(generateVoiceProfile(["one", "two", "three"])).rejects.toBeInstanceOf(UpstreamError);
    expect(mCallModel).toHaveBeenCalledTimes(2);
    expect(existsSync(path.join(state.tmpRoot, "content", "voice.md"))).toBe(false);
  });

  it("sanitizeVoicePii preserves numbers in style rules while redacting contact info", () => {
    const cleaned = sanitizeVoicePii(
      "Length: 6 to 14 words. Email me@example.org or visit https://example.org/x or call (415) 555-0199.",
    );
    expect(cleaned).toContain("6 to 14 words");
    expect(cleaned).not.toContain("me@example.org");
    expect(cleaned).not.toContain("https://example.org/x");
    expect(cleaned).not.toContain("555-0199");
  });

  it("reading the voice guide during 300 concurrent saves never finds it missing or empty", async () => {
    await fs.writeFile(path.join(state.tmpRoot, "content", "voice.md"), `${VALID_VOICE}\n`, "utf8");
    mCallModel.mockResolvedValue({
      text: VALID_VOICE,
      model: "test/adapt",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
      attempts: ["test/adapt"],
    });

    const samples = ["Sample one.", "Sample two.", "Sample three."];
    const tasks: Array<Promise<unknown>> = [];
    let reads = 0;
    for (let i = 0; i < 300; i++) {
      tasks.push(generateVoiceProfile(samples));
      tasks.push(
        readVoiceProfile().then((result) => {
          expect(result.exists).toBe(true);
          expect(result.content.trim().length).toBeGreaterThan(0);
          expect(result.content).toContain("# Voice");
          reads++;
        }),
      );
    }

    await Promise.all(tasks);
    expect(reads).toBe(300);
  }, 30_000);
});
