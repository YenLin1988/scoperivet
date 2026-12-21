// Deterministic Scope Drift Guard & Local Monthly Usage Insights
// Zero external telemetry: all baselines and monthly counters live purely in local Forge Storage.

import { isScopeRivetScaffolding } from "./gwtBuilder";

export interface SpecSnapshot {
  contentHash: string;
  requirementLines: string[];
  gwtLines: string[];
  numericThresholds: string[];
}

export interface SpecBaseline {
  issueKey: string;
  lockedAt: string;
  snapshot: SpecSnapshot;
}

export interface DriftReport {
  hasDrift: boolean;
  addedRequirements: string[];
  removedRequirements: string[];
  editedCriteriaCount: number;
  changedThresholds: string[];
  summary: string | null;
}

export interface LocalMonthlyUsage {
  monthUtc: string; // YYYY-MM
  monthlyAudits: number;
  monthlyDriftsCaught: number;
}

const NUMERIC_THRESHOLD_RE =
  /\b\d[\d,]*(?:\.\d+)?\s*(?:ms|s|sec|seconds?|min|minutes?|%|rows?|items?|records?|mb|kb|gb|px|tokens?|chars?|characters?)?\b/gi;

// Deterministic 64-bit FNV-1a hex digest (dependency-free, works in Node Forge & UI runtime)
export function deterministicHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + (i & 0xff);
    h2 = Math.imul(h2, 0x01000193) >>> 0;
  }
  return `${h1.toString(16).padStart(8, "0")}${h2.toString(16).padStart(8, "0")}`;
}

// Same canonical form for Markdown-ish text and text read back from Jira ADF:
// heading, list and emphasis syntax never counts as a scope change.
function normalizeLines(description: string): string[] {
  return (description ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .filter((line) => !isScopeRivetScaffolding(line))
    .map((line) =>
      line
        .replace(/<!--.*?-->/g, "")
        .trim()
        .replace(/^#{1,6}\s+/, "")
        .replace(/^(?:\d+[.)]|[-*•])\s+/, "")
        .replace(/^_(.*)_$/, "$1")
        .replace(/\s+/g, " ")
    )
    .filter((line) => line.length > 0);
}

export function extractSpecSnapshot(description: string): SpecSnapshot {
  const lines = normalizeLines(description);
  const gwtLines = lines.filter((line) => /\bgiven\b.*\bwhen\b.*\bthen\b/i.test(line));
  const requirementLines = lines.filter((line) => !/\bgiven\b.*\bwhen\b.*\bthen\b/i.test(line));
  const thresholds = Array.from(
    new Set(
      (lines.join("\n").match(NUMERIC_THRESHOLD_RE) ?? [])
        .map((m) => m.trim().toLowerCase())
        .filter((m) => /\d/.test(m))
    )
  ).sort();

  const canonical = JSON.stringify({ requirementLines, gwtLines, thresholds });
  return {
    contentHash: deterministicHash(canonical),
    requirementLines,
    gwtLines,
    numericThresholds: thresholds,
  };
}

export function createBaseline(
  issueKey: string,
  description: string,
  nowIso: string = new Date().toISOString()
): SpecBaseline {
  return {
    issueKey: issueKey.trim(),
    lockedAt: nowIso,
    snapshot: extractSpecSnapshot(description),
  };
}

export function detectScopeDrift(
  baseline: SpecBaseline | null,
  currentDescription: string
): DriftReport {
  if (!baseline) {
    return {
      hasDrift: false,
      addedRequirements: [],
      removedRequirements: [],
      editedCriteriaCount: 0,
      changedThresholds: [],
      summary: null,
    };
  }

  const current = extractSpecSnapshot(currentDescription);
  // Re-normalise stored lines so baselines locked by earlier versions compare the same way.
  const locked = extractSpecSnapshot(
    [...baseline.snapshot.requirementLines, ...baseline.snapshot.gwtLines].join("\n")
  );
  if (current.contentHash === locked.contentHash) {
    return {
      hasDrift: false,
      addedRequirements: [],
      removedRequirements: [],
      editedCriteriaCount: 0,
      changedThresholds: [],
      summary: null,
    };
  }

  const baseReqSet = new Set(locked.requirementLines);
  const currReqSet = new Set(current.requirementLines);
  const addedRequirements = current.requirementLines.filter((l) => !baseReqSet.has(l));
  const removedRequirements = locked.requirementLines.filter((l) => !currReqSet.has(l));

  const baseGwtSet = new Set(locked.gwtLines);
  const currGwtSet = new Set(current.gwtLines);
  let editedCriteriaCount = 0;
  for (const line of locked.gwtLines) {
    if (!currGwtSet.has(line)) editedCriteriaCount += 1;
  }
  for (const line of current.gwtLines) {
    if (!baseGwtSet.has(line)) editedCriteriaCount += 1;
  }
  // If a single line was edited in place, both removed & added count once
  if (
    locked.gwtLines.length === current.gwtLines.length &&
    editedCriteriaCount > 0 &&
    editedCriteriaCount % 2 === 0
  ) {
    editedCriteriaCount = editedCriteriaCount / 2;
  }

  const baseNumSet = new Set(locked.numericThresholds);
  const currNumSet = new Set(current.numericThresholds);
  const changedThresholds = [
    ...current.numericThresholds.filter((t) => !baseNumSet.has(t)).map((t) => `+${t}`),
    ...locked.numericThresholds.filter((t) => !currNumSet.has(t)).map((t) => `-${t}`),
  ];

  const parts: string[] = [];
  if (addedRequirements.length > 0) {
    parts.push(`+${addedRequirements.length} unverified ${addedRequirements.length === 1 ? "item" : "items"}`);
  }
  if (removedRequirements.length > 0) {
    parts.push(`-${removedRequirements.length} removed`);
  }
  if (editedCriteriaCount > 0) {
    parts.push(`${editedCriteriaCount} ${editedCriteriaCount === 1 ? "criterion" : "criteria"} edited`);
  }
  if (changedThresholds.length > 0 && parts.length === 0) {
    parts.push(`${changedThresholds.length} threshold change(s)`);
  }

  const detail = parts.length > 0 ? parts.join(", ") : "description modified";
  const summary = `Scope Drift Detected: Issue scope changed after Sprint Lock (${detail}). Re-audit or notify the team.`;

  return {
    hasDrift: true,
    addedRequirements,
    removedRequirements,
    editedCriteriaCount,
    changedThresholds,
    summary,
  };
}

export function formatDriftComment(issueKey: string, drift: DriftReport): string {
  const lines = [
    `[ScopeRivet] Scope Drift Warning for ${issueKey}`,
    drift.summary ?? "Issue scope changed after Sprint Lock.",
  ];
  if (drift.addedRequirements.length > 0) {
    lines.push("Added requirements:");
    for (const item of drift.addedRequirements.slice(0, 5)) {
      lines.push(`- ${item}`);
    }
  }
  if (drift.changedThresholds.length > 0) {
    lines.push(`Changed thresholds: ${drift.changedThresholds.join(", ")}`);
  }
  lines.push("Action: Review changes and re-lock the Sprint Baseline in the ScopeRivet Jira panel.");
  return lines.join("\n");
}

export function getUtcMonthKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function normalizeMonthlyUsage(
  existing: LocalMonthlyUsage | null | undefined,
  now: Date = new Date()
): LocalMonthlyUsage {
  const currentMonth = getUtcMonthKey(now);
  if (!existing || existing.monthUtc !== currentMonth) {
    return {
      monthUtc: currentMonth,
      monthlyAudits: 0,
      monthlyDriftsCaught: 0,
    };
  }
  return {
    monthUtc: currentMonth,
    monthlyAudits: Math.max(0, existing.monthlyAudits),
    monthlyDriftsCaught: Math.max(0, existing.monthlyDriftsCaught),
  };
}

export function recordLocalAudit(
  existing: LocalMonthlyUsage | null | undefined,
  now: Date = new Date()
): LocalMonthlyUsage {
  const base = normalizeMonthlyUsage(existing, now);
  return {
    ...base,
    monthlyAudits: base.monthlyAudits + 1,
  };
}

export function recordLocalDrift(
  existing: LocalMonthlyUsage | null | undefined,
  now: Date = new Date()
): LocalMonthlyUsage {
  const base = normalizeMonthlyUsage(existing, now);
  return {
    ...base,
    monthlyDriftsCaught: base.monthlyDriftsCaught + 1,
  };
}
