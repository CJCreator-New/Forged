import type { Platform } from "../store/daily";
import { formatMarkdown, readMarkdown, writeMarkdown, type MarkdownDoc } from "../store/markdown";
import {
  ExportBlockedError,
  ExportNotFoundError,
  evaluatePostExportGate,
  isEnoent,
  resolvePostRelativePath,
  validatePostTarget,
} from "./shared";

export interface ExportPostInput {
  date: unknown;
  channel: unknown;
  week?: unknown;
  scope?: unknown;
  overrideHealthClaims?: boolean;
}

export interface ExportPostResult {
  path: string;
  id: string;
  platform: Platform;
  date: string;
  week?: string;
  status: "exported";
  data: Record<string, unknown>;
  body: string;
  markdown: string;
  softWarnings: string[];
}

export async function exportPost(input: ExportPostInput): Promise<ExportPostResult> {
  const target = validatePostTarget(input);
  const relPath = resolvePostRelativePath(target);

  let doc: MarkdownDoc;
  try {
    doc = await readMarkdown(relPath);
  } catch (err) {
    if (isEnoent(err)) {
      throw new ExportNotFoundError(`Post not found at content/${relPath}.`);
    }
    throw err;
  }

  const gate = evaluatePostExportGate(doc, target.channel, {
    overrideHealthClaims: input.overrideHealthClaims === true,
  });
  if (!gate.allowed) {
    throw new ExportBlockedError(gate.reasons.join(" "), {
      reasons: gate.reasons,
      hardFails: gate.hardFails,
      reviewBlocked: gate.reviewBlocked,
    });
  }

  const updatedData: Record<string, unknown> = {
    ...doc.data,
    status: "exported",
  };
  const updatedDoc: MarkdownDoc = {
    data: updatedData,
    body: doc.body,
  };

  await writeMarkdown(relPath, updatedDoc);
  const markdown = formatMarkdown(updatedDoc);
  const id =
    typeof updatedData.id === "string" && updatedData.id.trim() !== ""
      ? updatedData.id.trim()
      : `${target.date}-${target.channel}`;

  return {
    path: relPath,
    id,
    platform: target.channel,
    date: target.date,
    ...(target.week ? { week: target.week } : {}),
    status: "exported",
    data: updatedData,
    body: updatedDoc.body.trim(),
    markdown,
    softWarnings: gate.softWarnings,
  };
}
