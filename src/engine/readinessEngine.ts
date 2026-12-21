// Deterministic Spec Readiness Engine (Zero Egress, Runs on Atlassian Forge)
// Produces a 0-100 readiness score and exactly 3 gap cards sorted MISSING > GAP > PASS.

import { isScopeRivetScaffolding } from "./gwtBuilder";
import { detectTopic } from "./topic";

export type GapId = "edge_cases" | "error_states" | "acceptance_criteria";
export type GapStatus = "MISSING" | "GAP" | "PASS";
export type ScoreBand = "Ready for Sprint" | "Needs Clarification" | "Blocked";

export interface SpecGapItem {
  id: GapId;
  label: string;
  status: GapStatus;
  ruleCode: string;
  summary: string;
  draftedForHumanReview: boolean;
}

export interface AuditInput {
  issueKey: string;
  summary: string;
  description: string;
  confluenceSummary?: string;
  confluenceUnavailable?: boolean;
}

export interface AuditResult {
  issueKey: string;
  score: number;
  band: ScoreBand;
  gaps: [SpecGapItem, SpecGapItem, SpecGapItem];
  vagueTermsFound: string[];
  gwtCount: number;
  isEmptyContext: boolean;
  confluenceWarning: string | null;
  durationMs: number;
  auditedAt: string;
}

export const CONFLUENCE_UNAVAILABLE_WARNING =
  "Could not reach linked Confluence page (check app permissions). Auditing from Jira fields only.";

export const EMPTY_ISSUE_WARNING =
  "This ticket has very little context yet. Add a 1-sentence goal to Jira Description or load a sample story to preview ScopeRivet.";

// Edge-case categories. Each matches the common ways of writing the same boundary, not one exact phrase.
const EDGE_RULES: RegExp[] = [
  // Empty, unknown or missing data
  /\b(empty|zero|0\s+matching|no\s+(?:matching\s+)?(?:results?|records?|items?|rows?|data|account|match(?:es)?)|nothing\s+(?:matche[ds]|is\s+found|to\s+\w+)|null|blank|missing\s+data|unregistered|not\s+(?:yet\s+)?(?:registered|found)|unknown\s+(?:e-?mail|address|account|user|id)|(?:does\s+not|doesn['’]t)\s+exist|non[- ]?existent)\b/i,
  // Size, count and rate limits
  /\b(max(?:imum)?|limit(?:s|ed|ing)?|cap(?:ped)?|threshold|truncat\w*|paginat\w*|batch(?:es|ed)?|chunk\w*|throttl\w*|too\s+(?:many|long|large|big)|(?:more|larger|longer|greater|bigger)\s+than\s+\d[\d,]*|(?:at\s+most|up\s+to|exceed(?:s|ed|ing)?)\s+\d[\d,]*|>\s*\d[\d,]*|\d[\d,]*\s*(?:rows?|records?|items?|chars?|characters?|mb|kb|gb))\b/i,
  // Expiry and reuse
  /\b(expir(?:e|es|ed|y|ation|ing)|already[- ](?:been\s+)?(?:used|redeemed|consumed)|used\s+(?:twice|before)|re-?used?|single[- ]use|one[- ]time|stale|revoked|no\s+longer\s+valid)\b/i,
  // Concurrency and repeated submission
  /\b(concurren\w*|duplicat\w*|idempoten\w*|double[- ]?(?:click|submi|tap)\w*|race\s+condition|rate[- ]?limit\w*|debounc\w*|in[- ]?flight|already\s+in\s+progress|simultaneous\w*|lock(?:ed|ing)?)\b/i,
  // Invalid input and encoding
  /\b(special[- ]char\w*|commas?|quotes?|escap\w*|utf-?8|unicode|sanitiz\w*|invalid|malformed|unsupported|(?:wrong|incorrect|bad)\s+(?:format|type|input|value)|boundary|edge\s+cases?)\b/i,
];

const ERROR_PERMISSION_RE =
  /\b(permission|unauthori[sz]ed|forbidden|403|401|access\s+denied|lack(?:s|ing)?\s+\w*\s*permission|role)\b/i;
const ERROR_TIMEOUT_RE =
  /\b(timeout|timed?\s+out|offline|network\s+(?:error|fail)|50[0234]|unavailable|disconnect|degrad)\b/i;
const ERROR_FALLBACK_RE =
  /\b(error\s+(?:message|banner|state|toast|banner)|fallback|user[- ]?facing|warning\s+message|inline\s+error|display\s+an?\s+error|show\s+an?\s+error)\b/i;
const ERROR_RETRY_RE =
  /\b(retry|try\s+again|recover|rollback|preserve\s+input|manual\s+copy)\b/i;

const GWT_BLOCK_RE = /\bgiven\b[\s\S]{3,320}?\bwhen\b[\s\S]{3,320}?\bthen\b/gi;
const MEASURABLE_RE =
  /\b(\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds?|min|minutes?|%|rows?|items?|records?|mb|kb|px|tokens?|chars?|characters?)|http\s*[245]\d\d|within\s+\d+)\b/i;
const VAGUE_TERMS = [
  "fast",
  "clean",
  "nice",
  "easy",
  "simple",
  "good",
  "better",
  "properly",
  "seamlessly",
  "quickly",
  "asap",
  "user-friendly",
  "intuitive",
];

const GAP_SORT_ORDER: Record<GapStatus, number> = {
  MISSING: 0,
  GAP: 1,
  PASS: 2,
};

export function classifyScoreBand(score: number): ScoreBand {
  if (score >= 80) return "Ready for Sprint";
  if (score >= 50) return "Needs Clarification";
  return "Blocked";
}

function findVagueTerms(text: string): string[] {
  const lower = text.toLowerCase();
  const hits: string[] = [];
  for (const term of VAGUE_TERMS) {
    const pattern = new RegExp(`\\b${term.replace("-", "[-\\s]")}\\b`, "i");
    if (pattern.test(lower)) {
      hits.push(term);
    }
  }
  return hits;
}

function countGwtCriteria(text: string): number {
  const matches = text.match(GWT_BLOCK_RE);
  return matches ? matches.length : 0;
}

export function runReadinessAudit(input: AuditInput): AuditResult {
  const startedAt = Date.now();
  const summary = (input.summary ?? "").trim();
  const description = (input.description ?? "")
    .split("\n")
    .filter((line) => !isScopeRivetScaffolding(line))
    .join("\n")
    .trim();
  const topic = detectTopic(summary, description);
  const confluence = (input.confluenceSummary ?? "").trim();
  const combined = [summary, description, confluence].filter(Boolean).join("\n");
  const isEmptyContext = `${summary} ${description}`.trim().length < 15;

  // 1. Edge Cases (max 30 pts)
  const edgeSignals = EDGE_RULES.filter((rule) => rule.test(combined)).length;

  let edgeScore = 0;
  let edgeGap: SpecGapItem;
  if (edgeSignals >= 2) {
    edgeScore = edgeSignals >= 3 ? 30 : 27;
    edgeGap = {
      id: "edge_cases",
      label: "Edge Cases",
      status: "PASS",
      ruleCode: "RULE-EC-00",
      summary: `${edgeSignals} boundary behaviors defined (missing data, limits, expiry, duplicates, or invalid input).`,
      draftedForHumanReview: true,
    };
  } else if (edgeSignals === 1) {
    edgeScore = 15;
    edgeGap = {
      id: "edge_cases",
      label: "Edge Cases",
      status: "GAP",
      ruleCode: "RULE-EC-01",
      summary: `Partial boundary coverage. Specify: ${topic.edgeHint}.`,
      draftedForHumanReview: true,
    };
  } else {
    edgeScore = 4;
    edgeGap = {
      id: "edge_cases",
      label: "Edge Cases",
      status: "MISSING",
      ruleCode: "RULE-EC-02",
      summary: `No boundary behavior defined. Specify: ${topic.edgeHint}.`,
      draftedForHumanReview: true,
    };
  }

  // 2. Error States (max 30 pts)
  const hasPermissionErr = ERROR_PERMISSION_RE.test(combined);
  const hasTimeoutErr = ERROR_TIMEOUT_RE.test(combined);
  const hasFallbackMsg = ERROR_FALLBACK_RE.test(combined);
  const hasRetry = ERROR_RETRY_RE.test(combined);
  const errorSignals = [hasPermissionErr, hasTimeoutErr, hasFallbackMsg, hasRetry].filter(Boolean).length;

  let errorScore = 0;
  let errorGap: SpecGapItem;
  if (errorSignals >= 2) {
    errorScore = errorSignals >= 3 ? 30 : 26;
    errorGap = {
      id: "error_states",
      label: "Error States",
      status: "PASS",
      ruleCode: "RULE-ER-00",
      summary: `${errorSignals} failure-handling paths specified (permission, timeout, or retry fallback).`,
      draftedForHumanReview: true,
    };
  } else if (errorSignals === 1) {
    errorScore = 14;
    errorGap = {
      id: "error_states",
      label: "Error States",
      status: "GAP",
      ruleCode: "RULE-ER-01",
      summary: `Incomplete error recovery. Specify: ${topic.errorHint}.`,
      draftedForHumanReview: true,
    };
  } else {
    errorScore = 4;
    errorGap = {
      id: "error_states",
      label: "Error States",
      status: "MISSING",
      ruleCode: "RULE-ER-02",
      summary: `No failure handling defined. Specify: ${topic.errorHint}.`,
      draftedForHumanReview: true,
    };
  }

  // 3. Acceptance Criteria (max 40 pts)
  const gwtCount = countGwtCriteria(combined);
  const hasMeasurable = MEASURABLE_RE.test(combined);
  const vagueTermsFound = findVagueTerms(combined);
  const hasContext = !isEmptyContext && combined.length >= 40;

  let acScore = 0;
  let acGap: SpecGapItem;
  if (gwtCount >= 3 && hasMeasurable) {
    acScore = gwtCount >= 4 ? 40 : 36;
    acGap = {
      id: "acceptance_criteria",
      label: "Acceptance Criteria",
      status: "PASS",
      ruleCode: "RULE-AC-00",
      summary: `${gwtCount} Given-When-Then criteria with measurable assertions ready.`,
      draftedForHumanReview: true,
    };
  } else if (gwtCount >= 1 || (hasContext && hasMeasurable)) {
    acScore = gwtCount >= 2 ? 28 : 20;
    acGap = {
      id: "acceptance_criteria",
      label: "Acceptance Criteria",
      status: "GAP",
      ruleCode: "RULE-AC-01",
      summary:
        gwtCount >= 1
          ? `Only ${gwtCount} Given-When-Then criterion found; add measurable thresholds to cover edge and error paths.`
          : "Requirements lack structured Given-When-Then testable assertions.",
      draftedForHumanReview: true,
    };
  } else if (hasContext) {
    acScore = 18;
    const vagueNote =
      vagueTermsFound.length > 0
        ? `Subjective phrasing (${vagueTermsFound.slice(0, 3).map((t) => `"${t}"`).join(", ")}) without testable Given-When-Then thresholds.`
        : "No structured Given-When-Then acceptance criteria defined.";
    acGap = {
      id: "acceptance_criteria",
      label: "Acceptance Criteria",
      status: "GAP",
      ruleCode: "RULE-AC-02",
      summary: vagueNote,
      draftedForHumanReview: true,
    };
  } else {
    acScore = 4;
    acGap = {
      id: "acceptance_criteria",
      label: "Acceptance Criteria",
      status: "MISSING",
      ruleCode: "RULE-AC-03",
      summary: "Insufficient ticket context to form testable Given-When-Then acceptance criteria.",
      draftedForHumanReview: true,
    };
  }

  // Penalty for unquantified vague terms when measurable thresholds are absent
  const vaguePenalty = hasMeasurable ? Math.min(4, vagueTermsFound.length * 2) : Math.min(12, vagueTermsFound.length * 4);
  const rawScore = isEmptyContext ? Math.min(20, edgeScore + errorScore + acScore) : edgeScore + errorScore + acScore - vaguePenalty;
  const score = Math.max(0, Math.min(100, rawScore));

  const sorted = [edgeGap, errorGap, acGap].sort(
    (a, b) => GAP_SORT_ORDER[a.status] - GAP_SORT_ORDER[b.status]
  ) as [SpecGapItem, SpecGapItem, SpecGapItem];

  return {
    issueKey: input.issueKey.trim() || "UNSPECIFIED",
    score,
    band: classifyScoreBand(score),
    gaps: sorted,
    vagueTermsFound,
    gwtCount,
    isEmptyContext,
    confluenceWarning: input.confluenceUnavailable ? CONFLUENCE_UNAVAILABLE_WARNING : null,
    durationMs: Math.max(1, Date.now() - startedAt),
    auditedAt: new Date().toISOString(),
  };
}
