export type AriaNode = {
  role: string;
  name: string;
  attrs: string[];
  text: string;
  props: Record<string, string>;
  children: AriaNode[];
  parent: AriaNode | null;
};

export const CONTROL_ROLES = new Set(["button", "link", "tab", "switch", "checkbox", "radio", "textbox", "searchbox", "combobox", "spinbutton", "slider"]);
export const CONTAINER_ROLES = new Set(["region", "group", "radiogroup", "tablist", "tabpanel", "dialog", "article", "listitem", "row", "main"]);
export const FILLER = /^(?:click here|click|please|button|link|here)\b|^the\s/i;

function unquote(value: string): string {
  const v = value.trim();
  if (v.startsWith('"') && v.endsWith('"') && v.length > 1) {
    try {
      return JSON.parse(v) as string;
    } catch {
      return v.slice(1, -1);
    }
  }
  if (v.startsWith("'") && v.endsWith("'") && v.length > 1) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

function splitEntry(line: string): { key: string; value: string } {
  if (line.startsWith("'")) {
    let i = 1;
    let key = "";
    while (i < line.length) {
      if (line[i] === "'" && line[i + 1] === "'") {
        key += "'";
        i += 2;
      } else if (line[i] === "'") break;
      else key += line[i++];
    }
    const rest = line.slice(i + 1).trim();
    return { key, value: rest.startsWith(":") ? unquote(rest.slice(1)) : "" };
  }
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted && ch === "\\") i++;
    else if (ch === '"') quoted = !quoted;
    else if (!quoted && ch === ":" && (i === line.length - 1 || line[i + 1] === " ")) return { key: line.slice(0, i), value: unquote(line.slice(i + 1)) };
  }
  return { key: line, value: "" };
}

function parseKey(key: string): { role: string; name: string; attrs: string[] } {
  const role = /^[a-zA-Z]+/.exec(key)?.[0] ?? key;
  let rest = key.slice(role.length).trim();
  let name = "";
  if (rest.startsWith('"')) {
    let end = 1;
    while (end < rest.length && rest[end] !== '"') end += rest[end] === "\\" ? 2 : 1;
    name = unquote(rest.slice(0, end + 1));
    rest = rest.slice(end + 1);
  } else if (rest.startsWith("/")) {
    const end = rest.lastIndexOf("/");
    name = rest.slice(0, end + 1);
    rest = rest.slice(end + 1);
  }
  const attrs = Array.from(rest.matchAll(/\[([^\]]*)\]/g)).map((m) => m[1]);
  return { role, name, attrs };
}

export function parseAria(snapshot: string): AriaNode {
  const root: AriaNode = { role: "root", name: "", attrs: [], text: "", props: {}, children: [], parent: null };
  const stack: { indent: number; node: AriaNode }[] = [{ indent: -1, node: root }];
  for (const raw of snapshot.split("\n")) {
    const trimmed = raw.trimStart();
    if (!trimmed.startsWith("- ")) continue;
    const indent = raw.length - trimmed.length;
    while (stack[stack.length - 1].indent >= indent) stack.pop();
    const parent = stack[stack.length - 1].node;
    const { key, value } = splitEntry(trimmed.slice(2));
    if (key.startsWith("/")) {
      parent.props[key.slice(1)] = value;
      continue;
    }
    const node: AriaNode = { ...parseKey(key), text: value, props: {}, children: [], parent };
    parent.children.push(node);
    stack.push({ indent, node });
  }
  return root;
}

export function flatten(node: AriaNode): AriaNode[] {
  return [node, ...node.children.flatMap(flatten)];
}

function label(node: AriaNode): string {
  if (node.name) return `${node.role} "${node.name.length > 40 ? `${node.name.slice(0, 40)}…` : node.name}"`;
  const same = node.parent ? node.parent.children.filter((c) => c.role === node.role) : [];
  return same.length > 1 ? `${node.role}[${same.indexOf(node) + 1}]` : node.role;
}

export function container(node: AriaNode): AriaNode | null {
  for (let cur = node.parent; cur; cur = cur.parent) if (CONTAINER_ROLES.has(cur.role)) return cur;
  return null;
}

export function trail(node: AriaNode | null): string {
  const parts: string[] = [];
  for (let cur = node; cur && cur.role !== "root"; cur = cur.parent) if (cur === node || CONTAINER_ROLES.has(cur.role)) parts.unshift(label(cur));
  return parts.join(" > ");
}

export type NameAudit = { controls: number; unnamed: string[]; filler: string[]; duplicates: string[]; firstHeading: string; firstHeadingLevel: number };

export function auditNames(root: AriaNode): NameAudit {
  const nodes = flatten(root);
  const controls = nodes.filter((n) => CONTROL_ROLES.has(n.role));
  const unnamed = controls.filter((n) => !n.name.trim()).map((n) => `${trail(n)} has no accessible name`);
  const filler = controls.filter((n) => FILLER.test(n.name.trim())).map((n) => `${trail(n)} starts with filler`);
  const groups = new Map<AriaNode | null, Map<string, AriaNode[]>>();
  for (const node of controls) {
    const name = node.name.trim().toLowerCase();
    if (!name) continue;
    const box = container(node);
    const names = groups.get(box) ?? new Map<string, AriaNode[]>();
    groups.set(box, names);
    const key = `${node.role} ${name}`;
    names.set(key, [...(names.get(key) ?? []), node]);
  }
  const duplicates: string[] = [];
  for (const [box, names] of groups) {
    for (const list of names.values()) {
      if (list.length > 1) duplicates.push(`${list.length} ${list[0].role} controls named "${list[0].name}" share ${trail(box) || "the page"}`);
    }
  }
  const heading = nodes.find((n) => n.role === "heading");
  const level = Number(heading?.attrs.find((a) => a.startsWith("level="))?.slice(6) ?? 0);
  return { controls: controls.length, unnamed, filler, duplicates, firstHeading: heading ? heading.name : "", firstHeadingLevel: level };
}
