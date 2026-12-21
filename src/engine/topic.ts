// Deterministic topic detection so hints and drafts match the ticket (no LLM).

export type TopicId = "csv_export" | "password_reset" | "file_upload" | "search" | "generic";

export interface TopicRules {
  id: TopicId;
  edgeHint: string;
  errorHint: string;
}

const TOPICS: Array<TopicRules & { pattern: RegExp }> = [
  {
    id: "password_reset",
    pattern: /password\s*(?:reset|recovery)|(?:reset|forgot(?:ten)?|recover)\s+(?:\w+\s+)?password|忘記密碼|重設密碼|密碼重設/i,
    edgeHint: "unregistered email, expired or reused reset link, and request rate limit",
    errorHint: "what the user sees when the email cannot be sent or the link is invalid, and how to retry",
  },
  {
    id: "csv_export",
    pattern: /\b(csv|export)\b/i,
    edgeHint: "zero matching records, maximum row count, special characters and double-clicks",
    errorHint: "missing permission, export timeout message and retry",
  },
  {
    id: "file_upload",
    pattern: /\b(upload|attach(?:ment)?)\b|上傳/i,
    edgeHint: "empty file, maximum file size, unsupported type and duplicate upload",
    errorHint: "interrupted upload, rejected file message and retry",
  },
  {
    id: "search",
    pattern: /\b(search|filter)\b|搜尋/i,
    edgeHint: "no results, very long or special-character queries and pagination limit",
    errorHint: "search timeout or service failure message and retry",
  },
];

const GENERIC: TopicRules = {
  id: "generic",
  edgeHint: "empty or invalid input, size limits and duplicate submission",
  errorHint: "missing permission, timeout message and retry",
};

export function detectTopic(summary: string, description = ""): TopicRules {
  // The summary is the strongest signal; fall back to the description.
  return (
    TOPICS.find((t) => t.pattern.test(summary)) ??
    TOPICS.find((t) => t.pattern.test(description)) ??
    GENERIC
  );
}
