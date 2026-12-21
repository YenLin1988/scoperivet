// ScopeRivet Backend Panel, Rovo Agent & rovo:mcp Service
// 100% Free · Runs on Atlassian Forge · Zero External Egress · Deterministic Local Rules

import {
  EMPTY_ISSUE_WARNING,
  runReadinessAudit,
  type AuditResult,
  type SpecGapItem,
} from "../engine/readinessEngine";
import {
  draftGivenWhenThen,
  hasExistingScopeRivetBlock,
  splitScopeRivetSection,
} from "../engine/gwtBuilder";
import { safeAppendScopeRivet, type AdfDoc } from "./adfUtils";
import {
  createBaseline,
  detectScopeDrift,
  formatDriftComment,
  getUtcMonthKey,
  recordLocalAudit,
  recordLocalDrift,
  type DriftReport,
  type LocalMonthlyUsage,
  type SpecBaseline,
} from "../engine/driftGuard";
import {
  buildMcpContract,
  type McpContractResult,
} from "../engine/mcpContract";

export const ERROR_WRITE_FAILED =
  "Could not update Jira Description (missing Edit Issues permission or temporary connection issue). Copy the drafted criteria below or retry.";

export const ERROR_COMMENT_FAILED =
  "Could not post the Scope Drift warning comment to Jira (check Add Comments permission). Try again or copy the summary manually.";

export interface StorageAdapter {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
}

export interface JiraIssueContext {
  issueKey: string;
  summary: string;
  descriptionText: string;
  descriptionAdf?: unknown;
  linkedConfluencePageIds: string[];
}

export interface ConfluenceContextResult {
  summary: string;
  unavailable: boolean;
}

export interface AtlassianAdapter {
  getIssue(issueKey: string): Promise<JiraIssueContext>;
  getConfluenceSummary(pageIds: string[]): Promise<ConfluenceContextResult>;
  updateIssueDescription(issueKey: string, description: AdfDoc): Promise<void>;
  addIssueComment(issueKey: string, commentText: string): Promise<void>;
}

export interface InitialPanelStateResponse {
  issueKey: string;
  hasLockedBaseline: boolean;
  hasExistingBlock: boolean;
  driftSummary: string | null;
  monthlyAudits: number;
  monthlyDriftsCaught: number;
}

export interface AuditPanelResponse {
  issueKey: string;
  score: number;
  band: AuditResult["band"];
  gaps: [SpecGapItem, SpecGapItem, SpecGapItem];
  draftedGwt: string;
  gwtCount: number;
  hasExistingBlock: boolean;
  emptyIssueWarning: string | null;
  confluenceWarning: string | null;
  driftSummary: string | null;
  mcpSnippet: string;
  mcpUri: string;
  mcpTokenCount: number;
  mcpTrimmed: boolean;
  monthlyAudits: number;
  monthlyDriftsCaught: number;
  durationMs: number;
}

export interface ApplyGwtResponse {
  status: "APPLIED" | "REQUIRES_CONFIRMATION" | "WRITE_FAILED";
  hasExistingBlock: boolean;
  writeError: string | null;
  audit?: AuditPanelResponse;
}

export interface RelockBaselineResponse {
  status: "RELOCKED";
  issueKey: string;
  lockedAt: string;
  driftSummary: null;
}

export interface PostDriftCommentResponse {
  status: "POSTED" | "NO_DRIFT" | "COMMENT_FAILED";
  message: string;
}

export interface RovoMcpContractActionResponse {
  issueKey: string;
  mcpUri: string;
  tokenCount: number;
  trimmed: boolean;
  budgetLabel: string;
  contract: McpContractResult["payload"];
  promptSnippet: string;
}

export interface RovoFlagDriftActionResponse {
  issueKey: string;
  hasBaseline: boolean;
  drift: DriftReport;
  commentPosted: boolean;
  commentError: string | null;
}

export function baselineStorageKey(issueKey: string): string {
  return `baseline:${issueKey.trim().toUpperCase()}`;
}

export function monthlyUsageStorageKey(monthUtc: string): string {
  return `insights:monthly:${monthUtc}`;
}

// Drafts come from the user's own text (not our written section) so they stay stable after Apply.
// Once a section exists, its criteria (possibly hand-edited) are what the IDE contract carries.
function draftFor(
  issue: JiraIssueContext,
  confluenceSummary: string,
  confluenceUnavailable: boolean
) {
  const section = splitScopeRivetSection(issue.descriptionText);
  const input = {
    issueKey: issue.issueKey,
    summary: issue.summary,
    description: section.baseDescription,
    confluenceSummary,
  };
  const draft = draftGivenWhenThen(
    input,
    runReadinessAudit({ ...input, confluenceUnavailable })
  );
  const current = section.criteria.length > 0 ? section.criteria : draft.criteria;
  return { draft, current, hasSection: section.hasSection };
}

export function createScopeRivetService(deps: {
  storage: StorageAdapter;
  atlassian: AtlassianAdapter;
  now?: () => Date;
}) {
  const nowFn = deps.now ?? (() => new Date());

  async function readMonthlyUsage(): Promise<LocalMonthlyUsage> {
    const monthUtc = getUtcMonthKey(nowFn());
    const stored = await deps.storage.get<LocalMonthlyUsage>(monthlyUsageStorageKey(monthUtc));
    if (stored && stored.monthUtc === monthUtc) {
      return stored;
    }
    return {
      monthUtc,
      monthlyAudits: 0,
      monthlyDriftsCaught: 0,
    };
  }

  async function writeMonthlyUsage(usage: LocalMonthlyUsage): Promise<void> {
    await deps.storage.set(monthlyUsageStorageKey(usage.monthUtc), usage);
  }

  async function loadIssueAndConfluence(issueKey: string): Promise<{
    issue: JiraIssueContext;
    confluenceSummary: string;
    confluenceUnavailable: boolean;
  }> {
    const issue = await deps.atlassian.getIssue(issueKey);
    if (issue.linkedConfluencePageIds.length === 0) {
      return {
        issue,
        confluenceSummary: "",
        confluenceUnavailable: false,
      };
    }

    try {
      const conf = await deps.atlassian.getConfluenceSummary(issue.linkedConfluencePageIds);
      return {
        issue,
        confluenceSummary: conf.summary,
        confluenceUnavailable: conf.unavailable,
      };
    } catch {
      return {
        issue,
        confluenceSummary: "",
        confluenceUnavailable: true,
      };
    }
  }

  async function getInitialState(issueKey: string): Promise<InitialPanelStateResponse> {
    const [usage, baseline, issue] = await Promise.all([
      readMonthlyUsage(),
      deps.storage.get<SpecBaseline>(baselineStorageKey(issueKey)),
      deps.atlassian.getIssue(issueKey),
    ]);

    const drift = detectScopeDrift(baseline ?? null, issue.descriptionText);

    return {
      issueKey: issue.issueKey,
      hasLockedBaseline: Boolean(baseline),
      hasExistingBlock: hasExistingScopeRivetBlock(issue.descriptionText),
      driftSummary: drift.hasDrift ? drift.summary : null,
      monthlyAudits: usage.monthlyAudits,
      monthlyDriftsCaught: usage.monthlyDriftsCaught,
    };
  }

  async function runAudit(issueKey: string): Promise<AuditPanelResponse> {
    const [{ issue, confluenceSummary, confluenceUnavailable }, baseline, currentUsage] =
      await Promise.all([
        loadIssueAndConfluence(issueKey),
        deps.storage.get<SpecBaseline>(baselineStorageKey(issueKey)),
        readMonthlyUsage(),
      ]);

    const audit = runReadinessAudit({
      issueKey: issue.issueKey,
      summary: issue.summary,
      description: issue.descriptionText,
      confluenceSummary,
      confluenceUnavailable,
    });

    const { draft, current } = draftFor(issue, confluenceSummary, confluenceUnavailable);

    const drift = detectScopeDrift(baseline ?? null, issue.descriptionText);
    const now = nowFn();
    let updatedUsage = recordLocalAudit(currentUsage, now);
    if (drift.hasDrift) {
      updatedUsage = recordLocalDrift(updatedUsage, now);
    }
    await writeMonthlyUsage(updatedUsage);

    const mcp = buildMcpContract({
      issueKey: issue.issueKey,
      summary: issue.summary,
      audit,
      givenWhenThen: current,
      drift,
    });

    return {
      issueKey: issue.issueKey,
      score: audit.score,
      band: audit.band,
      gaps: audit.gaps,
      draftedGwt: draft.formattedBlock,
      gwtCount: hasExistingScopeRivetBlock(issue.descriptionText) ? current.length : draft.criterionCount,
      hasExistingBlock: hasExistingScopeRivetBlock(issue.descriptionText),
      emptyIssueWarning: audit.isEmptyContext ? EMPTY_ISSUE_WARNING : null,
      confluenceWarning: audit.confluenceWarning,
      driftSummary: drift.hasDrift ? drift.summary : null,
      mcpSnippet: mcp.json,
      mcpUri: mcp.mcpUri,
      mcpTokenCount: mcp.tokenCount,
      mcpTrimmed: mcp.trimmed,
      monthlyAudits: updatedUsage.monthlyAudits,
      monthlyDriftsCaught: updatedUsage.monthlyDriftsCaught,
      durationMs: audit.durationMs,
    };
  }

  async function applyGwt(
    issueKey: string,
    options?: { confirmReplace?: boolean }
  ): Promise<ApplyGwtResponse> {
    const { issue, confluenceSummary, confluenceUnavailable } =
      await loadIssueAndConfluence(issueKey);

    const { draft } = draftFor(issue, confluenceSummary, confluenceUnavailable);

    const appended = safeAppendScopeRivet(issue.descriptionAdf ?? issue.descriptionText, draft.criteria, {
      confirmReplace: Boolean(options?.confirmReplace),
    });

    if (appended.status === "REQUIRES_CONFIRMATION") {
      return {
        status: "REQUIRES_CONFIRMATION",
        hasExistingBlock: true,
        writeError: null,
      };
    }

    let saved: JiraIssueContext;
    try {
      await deps.atlassian.updateIssueDescription(issue.issueKey, appended.doc);
      // Lock the baseline from what Jira actually stored, read the same way later audits read it.
      saved = await deps.atlassian.getIssue(issue.issueKey);
    } catch {
      return {
        status: "WRITE_FAILED",
        hasExistingBlock: hasExistingScopeRivetBlock(issue.descriptionText),
        writeError: ERROR_WRITE_FAILED,
      };
    }

    const newBaseline = createBaseline(
      issue.issueKey,
      saved.descriptionText,
      nowFn().toISOString()
    );
    await deps.storage.set(baselineStorageKey(issue.issueKey), newBaseline);

    const postAudit = runReadinessAudit({
      issueKey: issue.issueKey,
      summary: issue.summary,
      description: saved.descriptionText,
      confluenceSummary,
      confluenceUnavailable,
    });

    const postMcp = buildMcpContract({
      issueKey: issue.issueKey,
      summary: issue.summary,
      audit: postAudit,
      givenWhenThen: draft.criteria,
      drift: null,
    });

    const usage = await readMonthlyUsage();

    return {
      status: "APPLIED",
      hasExistingBlock: true,
      writeError: null,
      audit: {
        issueKey: issue.issueKey,
        score: postAudit.score,
        band: postAudit.band,
        gaps: postAudit.gaps,
        draftedGwt: draft.formattedBlock,
        gwtCount: draft.criterionCount,
        hasExistingBlock: true,
        emptyIssueWarning: postAudit.isEmptyContext ? EMPTY_ISSUE_WARNING : null,
        confluenceWarning: postAudit.confluenceWarning,
        driftSummary: null,
        mcpSnippet: postMcp.json,
        mcpUri: postMcp.mcpUri,
        mcpTokenCount: postMcp.tokenCount,
        mcpTrimmed: postMcp.trimmed,
        monthlyAudits: usage.monthlyAudits,
        monthlyDriftsCaught: usage.monthlyDriftsCaught,
        durationMs: postAudit.durationMs,
      },
    };
  }

  async function relockBaseline(issueKey: string): Promise<RelockBaselineResponse> {
    const issue = await deps.atlassian.getIssue(issueKey);
    const lockedAt = nowFn().toISOString();
    const baseline = createBaseline(issue.issueKey, issue.descriptionText, lockedAt);
    await deps.storage.set(baselineStorageKey(issue.issueKey), baseline);
    return {
      status: "RELOCKED",
      issueKey: issue.issueKey,
      lockedAt,
      driftSummary: null,
    };
  }

  async function postDriftComment(issueKey: string): Promise<PostDriftCommentResponse> {
    const [issue, baseline] = await Promise.all([
      deps.atlassian.getIssue(issueKey),
      deps.storage.get<SpecBaseline>(baselineStorageKey(issueKey)),
    ]);

    const drift = detectScopeDrift(baseline ?? null, issue.descriptionText);
    if (!drift.hasDrift) {
      return {
        status: "NO_DRIFT",
        message: "No Scope Drift detected against the locked Sprint Baseline.",
      };
    }

    const commentText = formatDriftComment(issue.issueKey, drift);
    try {
      await deps.atlassian.addIssueComment(issue.issueKey, commentText);
      return {
        status: "POSTED",
        message: "Scope Drift warning comment posted to Jira issue.",
      };
    } catch {
      return {
        status: "COMMENT_FAILED",
        message: ERROR_COMMENT_FAILED,
      };
    }
  }

  async function getIssueSpecContract(issueKey: string): Promise<RovoMcpContractActionResponse> {
    const [{ issue, confluenceSummary, confluenceUnavailable }, baseline] = await Promise.all([
      loadIssueAndConfluence(issueKey),
      deps.storage.get<SpecBaseline>(baselineStorageKey(issueKey)),
    ]);

    const audit = runReadinessAudit({
      issueKey: issue.issueKey,
      summary: issue.summary,
      description: issue.descriptionText,
      confluenceSummary,
      confluenceUnavailable,
    });

    const { draft, current } = draftFor(issue, confluenceSummary, confluenceUnavailable);

    const drift = detectScopeDrift(baseline ?? null, issue.descriptionText);
    const mcp = buildMcpContract({
      issueKey: issue.issueKey,
      summary: issue.summary,
      audit,
      givenWhenThen: current,
      drift,
    });

    return {
      issueKey: issue.issueKey,
      mcpUri: mcp.mcpUri,
      tokenCount: mcp.tokenCount,
      trimmed: mcp.trimmed,
      budgetLabel: mcp.budgetLabel,
      contract: mcp.payload,
      promptSnippet: mcp.promptSnippet,
    };
  }

  async function flagScopeDrift(
    issueKey: string,
    postComment = false
  ): Promise<RovoFlagDriftActionResponse> {
    const [issue, baseline] = await Promise.all([
      deps.atlassian.getIssue(issueKey),
      deps.storage.get<SpecBaseline>(baselineStorageKey(issueKey)),
    ]);

    const drift = detectScopeDrift(baseline ?? null, issue.descriptionText);
    let commentPosted = false;
    let commentError: string | null = null;

    if (drift.hasDrift && postComment) {
      try {
        await deps.atlassian.addIssueComment(
          issue.issueKey,
          formatDriftComment(issue.issueKey, drift)
        );
        commentPosted = true;
      } catch {
        commentError = ERROR_COMMENT_FAILED;
      }
    }

    return {
      issueKey: issue.issueKey,
      hasBaseline: Boolean(baseline),
      drift,
      commentPosted,
      commentError,
    };
  }

  return {
    getInitialState,
    runAudit,
    applyGwt,
    relockBaseline,
    postDriftComment,
    getIssueSpecContract,
    flagScopeDrift,
  };
}
