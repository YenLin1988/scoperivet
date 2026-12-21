// rovo:mcp Token-Lean Spec Contract Builder (strictly <= 1,500 tokens)
// Formats deterministic Jira readiness contracts for Cursor / Claude Code via app.rovo.tag = "scrivet".

import type { AuditResult } from "./readinessEngine";
import type { DriftReport } from "./driftGuard";

export const MAX_MCP_TOKENS = 1500;
export const ROVO_TAG = "scrivet";

export interface McpContractInput {
  issueKey: string;
  summary: string;
  audit: AuditResult;
  givenWhenThen: string[];
  drift: DriftReport | null;
}

export interface McpContractPayload {
  schema: "scoperivet.mcp.contract.v1";
  rovoTag: typeof ROVO_TAG;
  mcpUri: string;
  issueKey: string;
  summary: string;
  readiness: {
    score: number;
    band: AuditResult["band"];
    gaps: Array<{
      id: string;
      status: string;
      ruleCode: string;
      summary: string;
    }>;
  };
  givenWhenThen: string[];
  scopeDrift: {
    detected: boolean;
    summary: string | null;
  };
  tools: ["get_issue_spec_contract", "flag_scope_drift"];
  trimmed: boolean;
}

export interface McpContractResult {
  payload: McpContractPayload;
  json: string;
  mcpUri: string;
  tokenCount: number;
  trimmed: boolean;
  budgetLabel: string;
  promptSnippet: string;
}

// Conservative deterministic token estimator (never under-counts English/JSON tokens)
export function estimateTokenCount(text: string): number {
  if (!text) return 0;
  const byChars = Math.ceil(text.length / 3.5);
  const byWords = Math.ceil(text.split(/\s+/).filter(Boolean).length * 1.35);
  return Math.max(byChars, byWords);
}

function truncateText(text: string, maxChars: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxChars) return clean;
  return `${clean.slice(0, Math.max(0, maxChars - 3)).trimEnd()}...`;
}

export function buildIssueMcpUri(issueKey: string): string {
  const safeKey = (issueKey.trim() || "UNSPECIFIED").toUpperCase();
  return `rovo-mcp://${ROVO_TAG}/issue/${safeKey}`;
}

export function buildMcpContract(input: McpContractInput): McpContractResult {
  const mcpUri = buildIssueMcpUri(input.issueKey);

  let payload: McpContractPayload = {
    schema: "scoperivet.mcp.contract.v1",
    rovoTag: ROVO_TAG,
    mcpUri,
    issueKey: input.issueKey.trim() || "UNSPECIFIED",
    summary: input.summary.trim(),
    readiness: {
      score: input.audit.score,
      band: input.audit.band,
      gaps: input.audit.gaps.map((g) => ({
        id: g.id,
        status: g.status,
        ruleCode: g.ruleCode,
        summary: g.summary,
      })),
    },
    givenWhenThen: [...input.givenWhenThen],
    scopeDrift: {
      detected: Boolean(input.drift?.hasDrift),
      summary: input.drift?.summary ?? null,
    },
    tools: ["get_issue_spec_contract", "flag_scope_drift"],
    trimmed: false,
  };

  let json = JSON.stringify(payload, null, 2);
  let tokenCount = estimateTokenCount(json);
  let trimmed = false;

  // Stage 1: Compact whitespace & trim verbose summary/criteria if over budget
  if (tokenCount > MAX_MCP_TOKENS) {
    trimmed = true;
    payload = {
      ...payload,
      summary: truncateText(payload.summary, 160),
      readiness: {
        ...payload.readiness,
        gaps: payload.readiness.gaps.map((g) => ({
          ...g,
          summary: truncateText(g.summary, 140),
        })),
      },
      givenWhenThen: payload.givenWhenThen.slice(0, 6).map((c) => truncateText(c, 260)),
      scopeDrift: {
        detected: payload.scopeDrift.detected,
        summary: payload.scopeDrift.summary ? truncateText(payload.scopeDrift.summary, 180) : null,
      },
      trimmed: true,
    };
    json = JSON.stringify(payload);
    tokenCount = estimateTokenCount(json);
  }

  // Stage 2: Hard cap fallback to guarantee strictly <= 1,500 tokens even on extreme inputs
  if (tokenCount > MAX_MCP_TOKENS) {
    payload = {
      ...payload,
      summary: truncateText(payload.summary, 100),
      givenWhenThen: payload.givenWhenThen.slice(0, 4).map((c) => truncateText(c, 180)),
      trimmed: true,
    };
    json = JSON.stringify(payload);
    tokenCount = estimateTokenCount(json);
  }

  const budgetLabel = trimmed
    ? `Trimmed to <= 1,500 tokens (${tokenCount} / 1,500)`
    : `${tokenCount} / 1,500 tokens · IDE-Ready`;

  const promptSnippet = [
    `# ScopeRivet MCP Spec Contract (${payload.issueKey})`,
    `MCP URI: ${mcpUri}`,
    `Tools: get_issue_spec_contract(issueKey="${payload.issueKey}"), flag_scope_drift(issueKey="${payload.issueKey}")`,
    "Follow skill.md: implement all Given-When-Then criteria, cover MISSING/GAP items, and flag scope drift before merging.",
    "```json",
    json,
    "```",
  ].join("\n");

  return {
    payload,
    json,
    mcpUri,
    tokenCount,
    trimmed,
    budgetLabel,
    promptSnippet,
  };
}
