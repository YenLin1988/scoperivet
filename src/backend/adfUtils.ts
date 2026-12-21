// Atlassian Document Format (ADF) <-> Plain Text Utilities
// Pure local helpers for Jira Cloud REST API v3 description and comment payloads.

import {
  SCOPERIVET_BLOCK_END,
  SCOPERIVET_BLOCK_START,
  SCOPERIVET_SECTION_HEADING,
  SCOPERIVET_SECTION_NOTE,
} from "../engine/gwtBuilder";

export interface AdfNode {
  type: string;
  version?: number;
  text?: string;
  marks?: Array<{ type: string }>;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

export interface AdfDoc extends AdfNode {
  type: "doc";
  version: 1;
  content: AdfNode[];
}

const INLINE_TYPES = new Set(["text", "hardBreak", "mention", "emoji", "inlineCard", "status", "date"]);

function extractNodeText(node: unknown): string {
  if (typeof node === "string") return node;
  if (!node || typeof node !== "object") return "";

  const adf = node as AdfNode;
  if (adf.type === "text" && typeof adf.text === "string") return adf.text;
  if (adf.type === "hardBreak") return "\n";

  const children = Array.isArray(adf.content) ? adf.content : [];
  if (children.length === 0) {
    return typeof adf.attrs?.text === "string" ? adf.attrs.text : "";
  }

  const inline = children.every((child) => INLINE_TYPES.has(child.type));
  return children
    .map((child) => extractNodeText(child))
    .filter((part) => inline || part.length > 0)
    .join(inline ? "" : "\n");
}

export function adfToPlainText(description: unknown): string {
  if (typeof description === "string") {
    return description.replace(/\r\n/g, "\n").trim();
  }
  if (!description || typeof description !== "object") {
    return "";
  }
  return extractNodeText(description).replace(/\r\n/g, "\n").trim();
}

export function plainTextToAdf(text: string): AdfDoc {
  const normalized = (text ?? "").replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const content: AdfNode[] = [];

  for (const line of lines) {
    if (line.trim().length === 0) {
      continue;
    }
    if (line.startsWith("### ")) {
      content.push({
        type: "heading",
        attrs: { level: 3 },
        content: [{ type: "text", text: line.slice(4) }],
      });
    } else {
      content.push({
        type: "paragraph",
        content: [{ type: "text", text: line }],
      });
    }
  }

  if (content.length === 0) {
    content.push({
      type: "paragraph",
      content: [{ type: "text", text: "" }],
    });
  }

  return {
    type: "doc",
    version: 1,
    content,
  };
}

export function buildCommentAdf(commentText: string): AdfDoc {
  return plainTextToAdf(commentText);
}

export interface SafeAppendResult {
  status: "APPENDED" | "UPDATED" | "REQUIRES_CONFIRMATION";
  doc: AdfDoc;
  replacedExisting: boolean;
}

function toDoc(description: unknown): AdfDoc {
  if (typeof description === "string") return plainTextToAdf(description);
  const content = (description as AdfNode | null | undefined)?.content;
  return { type: "doc", version: 1, content: Array.isArray(content) ? content : [] };
}

function nodeLine(node: AdfNode): string {
  return extractNodeText(node).trim().replace(/^#{1,6}\s+/, "").replace(/^_(.*)_$/, "$1");
}

/** [start, end) of the ScopeRivet section among the top-level nodes, or null. */
function findSection(nodes: AdfNode[]): [number, number] | null {
  const start = nodes.findIndex((n) => {
    const line = nodeLine(n);
    return line === SCOPERIVET_BLOCK_START || line === SCOPERIVET_SECTION_HEADING;
  });
  if (start < 0) return null;
  const legacyEnd = nodes.findIndex((n, i) => i > start && nodeLine(n) === SCOPERIVET_BLOCK_END);
  if (nodeLine(nodes[start]) === SCOPERIVET_BLOCK_START && legacyEnd > start) {
    return [start, legacyEnd + 1];
  }
  let end = start + 1;
  while (end < nodes.length) {
    const node = nodes[end];
    const line = nodeLine(node);
    const ours =
      node.type === "orderedList" ||
      line === "" ||
      line === SCOPERIVET_SECTION_HEADING ||
      line === SCOPERIVET_SECTION_NOTE ||
      /^(?:\d+[.)]\s*)?given\b/i.test(line);
    if (!ours) break;
    end += 1;
    if (node.type === "orderedList") break;
  }
  return [start, end];
}

export function buildScopeRivetNodes(criteria: string[]): AdfNode[] {
  return [
    { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: SCOPERIVET_SECTION_HEADING }] },
    {
      type: "paragraph",
      content: [{ type: "text", text: SCOPERIVET_SECTION_NOTE, marks: [{ type: "em" }] }],
    },
    {
      type: "orderedList",
      content: criteria.map((text) => ({
        type: "listItem",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      })),
    },
  ];
}

/** Original description nodes are kept as they are; only the ScopeRivet section is added or replaced. */
export function safeAppendScopeRivet(
  description: unknown,
  criteria: string[],
  options?: { confirmReplace?: boolean }
): SafeAppendResult {
  const doc = toDoc(description);
  const nodes = doc.content.filter(
    (n) => !(n.type === "paragraph" && extractNodeText(n).trim() === "")
  );
  const section = findSection(nodes);
  const block = buildScopeRivetNodes(criteria);

  if (!section) {
    return { status: "APPENDED", doc: { ...doc, content: [...nodes, ...block] }, replacedExisting: false };
  }
  if (!options?.confirmReplace) {
    return { status: "REQUIRES_CONFIRMATION", doc, replacedExisting: false };
  }
  const content = [...nodes.slice(0, section[0]), ...block, ...nodes.slice(section[1])];
  return { status: "UPDATED", doc: { ...doc, content }, replacedExisting: true };
}
