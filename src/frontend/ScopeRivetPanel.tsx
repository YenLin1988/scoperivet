// src/frontend/ScopeRivetPanel.tsx — Atlassian Forge UI Kit (@forge/react >= 10)
// Architecture: 100% Free · Runs on Atlassian · Deterministic local rules · Zero external egress · tag = "scrivet"
import React, { useEffect, useState } from "react";
import ForgeReconciler, {
  Badge,
  Box,
  Button,
  CodeBlock,
  Heading,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  SectionMessageAction,
  Spinner,
  Stack,
  Text,
  xcss,
} from "@forge/react";
import { invoke, view } from "@forge/bridge";
import type { GapStatus, SpecGapItem } from "../engine/readinessEngine";
import type {
  ApplyGwtResponse,
  AuditPanelResponse,
  InitialPanelStateResponse,
  PostDriftCommentResponse,
  RelockBaselineResponse,
} from "../backend/panelService";
import { SAMPLE_DEMO_101 } from "./sampleDemo101";

export type PanelState = "empty" | "loading" | "ready" | "error";

export interface ScopeRivetPanelProps {
  issueKey: string;
  panelState: PanelState;
  isSampleMode: boolean;
  sampleApplied?: boolean;
  score: number | null;
  gaps: SpecGapItem[];
  draftedGwt: string;
  gwtCount?: number;
  hasExistingBlock: boolean;
  applySuccess?: boolean;
  writeError?: string | null;
  emptyIssueWarning?: string | null;
  driftSummary: string | null;
  confluenceWarning: string | null;
  mcpSnippet: string;
  mcpUri: string;
  mcpTokenCount: number;
  monthlyAudits: number;
  monthlyDriftsCaught: number;
  onRunAudit: () => void;
  onRetryConfluence?: () => void;
  onLoadSample: () => void;
  onExitSample: () => void;
  onApplyGwt: (confirmReplace?: boolean) => void;
  onRelockBaseline: () => void;
  onPostDriftComment: () => void;
  driftActionNotice?: string | null;
}

const cardStyle = xcss({
  backgroundColor: "elevation.surface.raised",
  borderColor: "color.border",
  borderStyle: "solid",
  borderWidth: "border.width",
  borderRadius: "border.radius",
  padding: "space.150",
});

const subtleStripStyle = xcss({
  backgroundColor: "color.background.neutral.subtle",
  borderColor: "color.border",
  borderStyle: "solid",
  borderWidth: "border.width",
  borderRadius: "border.radius",
  padding: "space.150",
});

function scoreBadgeAppearance(score: number): "added" | "default" | "removed" {
  if (score >= 80) return "added";
  if (score >= 50) return "default";
  return "removed";
}

function scoreLozengeAppearance(score: number): "success" | "moved" | "removed" {
  if (score >= 80) return "success";
  if (score >= 50) return "moved";
  return "removed";
}

function scoreLabel(score: number): string {
  if (score >= 80) return "Ready for Sprint";
  if (score >= 50) return "Needs Clarification";
  return "Blocked";
}

function gapAppearance(status: GapStatus): "removed" | "moved" | "success" {
  if (status === "MISSING") return "removed";
  if (status === "GAP") return "moved";
  return "success";
}

export function ScopeRivetPanel({
  issueKey,
  panelState,
  isSampleMode,
  sampleApplied = false,
  score,
  gaps,
  draftedGwt,
  gwtCount = 4,
  hasExistingBlock,
  applySuccess = false,
  writeError = null,
  emptyIssueWarning = null,
  driftSummary,
  confluenceWarning,
  mcpSnippet,
  mcpUri,
  mcpTokenCount,
  monthlyAudits,
  monthlyDriftsCaught,
  onRunAudit,
  onRetryConfluence,
  onLoadSample,
  onExitSample,
  onApplyGwt,
  onRelockBaseline,
  onPostDriftComment,
  driftActionNotice = null,
}: ScopeRivetPanelProps) {
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [showMcpFallback, setShowMcpFallback] = useState(false);
  const [showManualDraft, setShowManualDraft] = useState(false);
  const [copyStatus, setCopyStatus] = useState<string | null>(null);
  const [expandedPassIds, setExpandedPassIds] = useState<Record<string, boolean>>({});

  const togglePassCard = (id: string) => {
    setExpandedPassIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleApplyClick = () => {
    if (!isSampleMode && hasExistingBlock && !confirmReplace) {
      setConfirmReplace(true);
      return;
    }
    const confirmed = !isSampleMode && hasExistingBlock && confirmReplace;
    setConfirmReplace(false);
    onApplyGwt(confirmed);
  };

  const copyTextSafely = async (text: string, successMessage: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setCopyStatus(successMessage);
        setShowMcpFallback(false);
        return;
      }
      setShowMcpFallback(true);
      setCopyStatus(
        "Clipboard access is blocked in this browser view. Select and copy the MCP contract block below."
      );
    } catch {
      setShowMcpFallback(true);
      setCopyStatus(
        "Clipboard access is blocked in this browser view. Select and copy the MCP contract block below."
      );
    }
  };

  const handleCopyMcpSnippet = () =>
    copyTextSafely(
      mcpSnippet,
      `Copied to clipboard (${mcpTokenCount} / 1,500 tokens). Paste into Cursor or Claude Code with skill.md.`
    );

  const handleCopyMcpUri = () =>
    copyTextSafely(mcpUri, `Copied Issue MCP URI (${mcpUri}).`);

  // Sort gaps strictly: MISSING -> GAP -> PASS (PASS cards collapse by default)
  const sortedGaps = [...gaps].sort((a, b) => {
    const order: Record<GapStatus, number> = { MISSING: 0, GAP: 1, PASS: 2 };
    return order[a.status] - order[b.status];
  });

  const nonPassCount = sortedGaps.filter((g) => g.status !== "PASS").length;

  return (
    <Stack space="space.200">
      {/* ZONE 1: Header & Local Monthly Insights Strip */}
      <Inline spread="space-between" alignBlock="center" shouldWrap>
        <Inline space="space.100" alignBlock="center">
          <Heading as="h3">ScopeRivet</Heading>
          {score !== null ? (
            <>
              <Badge appearance={scoreBadgeAppearance(score)} max={100}>
                {score}
              </Badge>
              <Lozenge appearance={scoreLozengeAppearance(score)}>{scoreLabel(score)}</Lozenge>
            </>
          ) : (
            <Lozenge appearance="default">Not Audited</Lozenge>
          )}
        </Inline>
        <Inline space="space.100" alignBlock="center">
          <Text>{`${monthlyAudits} audits this month · 100% Free`}</Text>
          {panelState === "ready" && !isSampleMode && (
            <Button appearance="subtle" onClick={onRunAudit}>
              Re-audit
            </Button>
          )}
        </Inline>
      </Inline>

      <Text>100% Free · Runs on Atlassian · Deterministic rules · Zero external calls</Text>

      {/* ZONE 2: Sample Preview / Partial Fallback / Empty Issue / Empty / Loading / Score Banner */}
      {isSampleMode && (
        <SectionMessage
          appearance="information"
          title="Sample Preview (Read-Only)"
          actions={[
            <SectionMessageAction key="exit" onClick={onExitSample}>
              {`Exit Sample & Audit ${issueKey}`}
            </SectionMessageAction>,
          ]}
        >
          <Text>
            Sample Preview (Read-Only): Showing DEMO-101 before and after ScopeRivet. Your real Jira
            issue is untouched.
          </Text>
        </SectionMessage>
      )}

      {confluenceWarning && (
        <SectionMessage
          appearance="warning"
          title="Confluence context unavailable"
          actions={
            onRetryConfluence
              ? [
                  <SectionMessageAction key="retry-confluence" onClick={onRetryConfluence}>
                    Retry Confluence Check
                  </SectionMessageAction>,
                ]
              : undefined
          }
        >
          <Text>{confluenceWarning}</Text>
        </SectionMessage>
      )}

      {emptyIssueWarning && (
        <SectionMessage
          appearance="warning"
          title="More context recommended"
          actions={[
            <SectionMessageAction key="sample" onClick={onLoadSample}>
              Load Sample Unclear Ticket
            </SectionMessageAction>,
            <SectionMessageAction key="reaudit" onClick={onRunAudit}>
              Re-audit
            </SectionMessageAction>,
          ]}
        >
          <Text>{emptyIssueWarning}</Text>
        </SectionMessage>
      )}

      {writeError && (
        <SectionMessage
          appearance="error"
          title="Could not update Jira Description"
          actions={[
            <SectionMessageAction key="retry-apply" onClick={() => onApplyGwt(hasExistingBlock)}>
              Retry Apply
            </SectionMessageAction>,
            <SectionMessageAction
              key="manual-copy"
              onClick={() => setShowManualDraft((prev) => !prev)}
            >
              Copy Draft Manually
            </SectionMessageAction>,
          ]}
        >
          <Text>{writeError}</Text>
        </SectionMessage>
      )}

      {panelState === "empty" && (
        <Box xcss={subtleStripStyle}>
          <Stack space="space.150">
            <Text>
              No spec audit yet. Run a 15-second Readiness Check or load a sample Jira story to
              preview.
            </Text>
            <Inline space="space.100" shouldWrap>
              <Button appearance="primary" onClick={onRunAudit}>
                Run 15-Second Readiness Check
              </Button>
              <Button appearance="default" onClick={onLoadSample}>
                Load Sample Unclear Ticket
              </Button>
            </Inline>
          </Stack>
        </Box>
      )}

      {panelState === "loading" && (
        <Box xcss={subtleStripStyle}>
          <Inline space="space.100" alignBlock="center">
            <Spinner size="small" label="Auditing ticket specification" />
            <Text>Cross-checking issue context & linked Confluence pages for ambiguities…</Text>
          </Inline>
        </Box>
      )}

      {panelState === "ready" && score !== null && !applySuccess && (
        <SectionMessage appearance={score >= 80 ? "success" : "warning"}>
          <Text>
            {hasExistingBlock && !isSampleMode
              ? `Spec Score: ${score}/100 (${scoreLabel(score)}). ScopeRivet criteria (${gwtCount}) are already written to the Description — update only to regenerate them.`
              : score >= 80
              ? `Spec Score: ${score}/100 (${scoreLabel(score)}). ${gwtCount} Given-When-Then criteria drafted — 1 click to apply.`
              : `Spec Score: ${score}/100 (${scoreLabel(score)}). ${nonPassCount} spec gaps found and ${gwtCount} Given-When-Then criteria drafted — review and apply in 1 click.`}
          </Text>
        </SectionMessage>
      )}

      {panelState === "ready" && applySuccess && !isSampleMode && (
        <SectionMessage appearance="success">
          <Text>
            Given-When-Then criteria appended to Description and Sprint Baseline locked. MCP
            contract is ready for your IDE.
          </Text>
        </SectionMessage>
      )}

      {/* ZONE 3: Fixed 3-Gap Readiness Checklist */}
      {panelState === "ready" && (
        <Stack space="space.100">
          {sortedGaps.map((gap) => {
            const isCollapsedPass = gap.status === "PASS" && !expandedPassIds[gap.id];
            return (
              <Box key={gap.id} xcss={cardStyle}>
                <Stack space="space.050">
                  <Inline spread="space-between" alignBlock="center" shouldWrap>
                    <Inline space="space.100" alignBlock="center">
                      <Text>{gap.label}</Text>
                      <Lozenge appearance={gapAppearance(gap.status)}>{gap.status}</Lozenge>
                    </Inline>
                    {gap.status === "PASS" && (
                      <Button appearance="subtle" onClick={() => togglePassCard(gap.id)}>
                        {isCollapsedPass ? "Details" : "Hide"}
                      </Button>
                    )}
                  </Inline>
                  {!isCollapsedPass && (
                    <Text>{`${gap.ruleCode} · ${gap.summary} (Drafted for human review)`}</Text>
                  )}
                </Stack>
              </Box>
            );
          })}
        </Stack>
      )}

      {/* ZONE 4: Scope Drift Warning + One-Click Safe Append Given-When-Then */}
      {panelState === "ready" && driftSummary && (
        <SectionMessage
          appearance="warning"
          title="Scope Drift Detected"
          actions={[
            <SectionMessageAction key="relock" onClick={onRelockBaseline}>
              Re-lock Spec Baseline
            </SectionMessageAction>,
            <SectionMessageAction key="comment" onClick={onPostDriftComment}>
              Post Drift Warning Comment
            </SectionMessageAction>,
          ]}
        >
          <Text>{driftSummary}</Text>
        </SectionMessage>
      )}

      {driftActionNotice && (
        <SectionMessage appearance="information">
          <Text>{driftActionNotice}</Text>
        </SectionMessage>
      )}

      {panelState === "ready" && (draftedGwt || showManualDraft) && (
        <Box xcss={cardStyle}>
          <Stack space="space.150">
            <Inline spread="space-between" alignBlock="center" shouldWrap>
              <Heading as="h4">Drafted Acceptance Criteria (For Human Review)</Heading>
              <Lozenge appearance="default">Safe Append</Lozenge>
            </Inline>
            <CodeBlock
              language="text"
              showLineNumbers={false}
              shouldWrapLongLines
              text={draftedGwt}
            />
            {confirmReplace ? (
              <Box xcss={subtleStripStyle}>
                <Stack space="space.100">
                  <Text>
                    An existing ScopeRivet section was found in this description. Replace only the
                    ScopeRivet block? Your original text stays intact.
                  </Text>
                  <Inline space="space.100" alignBlock="center" shouldWrap>
                    <Button appearance="primary" onClick={handleApplyClick}>
                      Confirm Update
                    </Button>
                    <Button appearance="subtle" onClick={() => setConfirmReplace(false)}>
                      Cancel
                    </Button>
                  </Inline>
                </Stack>
              </Box>
            ) : (
              <Inline space="space.100" alignBlock="center" shouldWrap>
                <Button appearance="primary" onClick={handleApplyClick}>
                  {isSampleMode
                    ? sampleApplied
                      ? "Reset Sample Preview"
                      : "Preview Applied Spec"
                    : hasExistingBlock
                    ? "Update Given-When-Then in Description"
                    : "Apply Given-When-Then to Description"}
                </Button>
                <Text>
                  {hasExistingBlock && !isSampleMode
                    ? "Replaces only the ScopeRivet section — your other text stays intact."
                    : "Appends safely — preserves your existing description."}
                </Text>
              </Inline>
            )}
          </Stack>
        </Box>
      )}

      {/* ZONE 5: rovo:mcp Token-Lean Copy Card */}
      {panelState === "ready" && (
        <Box xcss={subtleStripStyle}>
          <Stack space="space.100">
            <Inline spread="space-between" alignBlock="center" shouldWrap>
              <Heading as="h4">rovo:mcp IDE Contract</Heading>
              <Lozenge appearance={mcpTokenCount <= 1500 ? "success" : "moved"}>
                {mcpTokenCount <= 1500
                  ? `MCP Contract · ${mcpTokenCount} / 1,500 tokens · IDE-Ready`
                  : `Trimmed to <= 1,500 tokens`}
              </Lozenge>
            </Inline>
            <Inline space="space.100" shouldWrap>
              <Button appearance="default" onClick={handleCopyMcpSnippet}>
                Copy MCP Prompt Snippet
              </Button>
              <Button appearance="subtle" onClick={handleCopyMcpUri}>
                Copy Issue MCP URI
              </Button>
            </Inline>
            {copyStatus && !showMcpFallback && <Text>{copyStatus}</Text>}
            {showMcpFallback && (
              <SectionMessage appearance="warning" title="Manual copy required">
                <Text>
                  Clipboard access is blocked in this browser view. Select and copy the MCP contract
                  block below.
                </Text>
              </SectionMessage>
            )}
            <CodeBlock
              language="json"
              showLineNumbers={false}
              shouldWrapLongLines
              text={mcpSnippet}
            />
          </Stack>
        </Box>
      )}

      {/* Local Monthly Usage Insights Bar (100% Free, Zero Paywall, Zero External Telemetry) */}
      <Box xcss={subtleStripStyle}>
        <Stack space="space.050">
          <Inline spread="space-between" alignBlock="center" shouldWrap>
            <Text>
              {`This month on this site: ${monthlyAudits} audits run · ${monthlyDriftsCaught} scope drifts caught. 100% Free · Runs on Atlassian · Zero external calls.`}
            </Text>
            <Lozenge appearance="success">100% Free · Runs on Atlassian</Lozenge>
          </Inline>
          <Inline space="space.150" alignBlock="center" shouldWrap>
            <Text>Deterministic rules · Zero external calls</Text>
            <Link href="https://yenlin1988.github.io/scoperivet/TERMS">Terms of Use</Link>
            <Link href="https://yenlin1988.github.io/scoperivet/PRIVACY">Privacy Policy</Link>
          </Inline>
        </Stack>
      </Box>
    </Stack>
  );
}

export function ScopeRivetApp() {
  const [issueKey, setIssueKey] = useState<string>("ISSUE");
  const [panelState, setPanelState] = useState<PanelState>("empty");
  const [isSampleMode, setIsSampleMode] = useState(false);
  const [sampleApplied, setSampleApplied] = useState(false);

  const [score, setScore] = useState<number | null>(null);
  const [gaps, setGaps] = useState<SpecGapItem[]>([]);
  const [draftedGwt, setDraftedGwt] = useState<string>("");
  const [gwtCount, setGwtCount] = useState<number>(4);
  const [hasExistingBlock, setHasExistingBlock] = useState<boolean>(false);
  const [applySuccess, setApplySuccess] = useState<boolean>(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [emptyIssueWarning, setEmptyIssueWarning] = useState<string | null>(null);
  const [driftSummary, setDriftSummary] = useState<string | null>(null);
  const [driftActionNotice, setDriftActionNotice] = useState<string | null>(null);
  const [confluenceWarning, setConfluenceWarning] = useState<string | null>(null);
  const [mcpSnippet, setMcpSnippet] = useState<string>("");
  const [mcpUri, setMcpUri] = useState<string>("");
  const [mcpTokenCount, setMcpTokenCount] = useState<number>(0);
  const [monthlyAudits, setMonthlyAudits] = useState<number>(0);
  const [monthlyDriftsCaught, setMonthlyDriftsCaught] = useState<number>(0);

  const applyAuditResult = (res: AuditPanelResponse) => {
    setIssueKey(res.issueKey);
    setScore(res.score);
    setGaps(res.gaps);
    setDraftedGwt(res.draftedGwt);
    setGwtCount(res.gwtCount);
    setHasExistingBlock(res.hasExistingBlock);
    setEmptyIssueWarning(res.emptyIssueWarning);
    setConfluenceWarning(res.confluenceWarning);
    setDriftSummary(res.driftSummary);
    setMcpSnippet(res.mcpSnippet);
    setMcpUri(res.mcpUri);
    setMcpTokenCount(res.mcpTokenCount);
    setMonthlyAudits(res.monthlyAudits);
    setMonthlyDriftsCaught(res.monthlyDriftsCaught);
    setPanelState("ready");
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const ctx = (await view.getContext()) as {
          extension?: { issue?: { key?: string } };
        };
        const resolvedKey = ctx?.extension?.issue?.key ?? "";
        if (!active || !resolvedKey) return;
        setIssueKey(resolvedKey);
        const init = await invoke<InitialPanelStateResponse>("getInitialState", {
          issueKey: resolvedKey,
        });
        if (!active) return;
        setHasExistingBlock(init.hasExistingBlock);
        setDriftSummary(init.driftSummary);
        setMonthlyAudits(init.monthlyAudits);
        setMonthlyDriftsCaught(init.monthlyDriftsCaught);
      } catch {
        // Keep clean empty state if initial context is not ready yet
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleRunAudit = async () => {
    setIsSampleMode(false);
    setSampleApplied(false);
    setApplySuccess(false);
    setWriteError(null);
    setDriftActionNotice(null);
    setPanelState("loading");
    try {
      const res = await invoke<AuditPanelResponse>("runAudit", { issueKey });
      applyAuditResult(res);
    } catch {
      setPanelState("error");
      setWriteError(
        "Could not complete the readiness check due to a temporary Jira connection issue. Retry to audit this ticket."
      );
    }
  };

  // DEMO-101 Read-Only Sample Preview: strictly local React state, 0 Jira/Storage mutations
  const handleLoadSample = () => {
    setIsSampleMode(true);
    setSampleApplied(false);
    setApplySuccess(false);
    setWriteError(null);
    setDriftActionNotice(null);
    setPanelState("ready");
  };

  const handleExitSample = () => {
    setIsSampleMode(false);
    setSampleApplied(false);
    setApplySuccess(false);
    void handleRunAudit();
  };

  const handleApplyGwt = async (confirmReplace = false) => {
    if (isSampleMode) {
      setSampleApplied((prev) => !prev);
      return;
    }

    setWriteError(null);
    setDriftActionNotice(null);
    try {
      const res = await invoke<ApplyGwtResponse>("applyGwt", {
        issueKey,
        confirmReplace,
      });
      if (res.status === "REQUIRES_CONFIRMATION") {
        setHasExistingBlock(true);
        return;
      }
      if (res.status === "WRITE_FAILED") {
        setWriteError(res.writeError);
        return;
      }
      if (res.audit) {
        applyAuditResult(res.audit);
      }
      setApplySuccess(true);
    } catch {
      setWriteError(
        "Could not update Jira Description (missing Edit Issues permission or temporary connection issue). Copy the drafted criteria below or retry."
      );
    }
  };

  const handleRelockBaseline = async () => {
    if (isSampleMode) return;
    try {
      const res = await invoke<RelockBaselineResponse>("relockBaseline", { issueKey });
      setDriftSummary(res.driftSummary);
      setDriftActionNotice("Sprint Baseline re-locked to the current Jira Description.");
    } catch {
      setDriftActionNotice("Could not re-lock Sprint Baseline. Please try again.");
    }
  };

  const handlePostDriftComment = async () => {
    if (isSampleMode) return;
    try {
      const res = await invoke<PostDriftCommentResponse>("postDriftComment", { issueKey });
      setDriftActionNotice(res.message);
    } catch {
      setDriftActionNotice(
        "Could not post the Scope Drift warning comment to Jira (check Add Comments permission)."
      );
    }
  };

  const activeSample = sampleApplied ? SAMPLE_DEMO_101.after : SAMPLE_DEMO_101.before;

  return (
    <ScopeRivetPanel
      issueKey={issueKey}
      panelState={isSampleMode ? "ready" : panelState}
      isSampleMode={isSampleMode}
      sampleApplied={sampleApplied}
      score={isSampleMode ? activeSample.score : score}
      gaps={isSampleMode ? activeSample.gaps : gaps}
      draftedGwt={isSampleMode ? activeSample.draftedGwt : draftedGwt}
      gwtCount={isSampleMode ? 4 : gwtCount}
      hasExistingBlock={isSampleMode ? false : hasExistingBlock}
      applySuccess={isSampleMode ? false : applySuccess}
      writeError={isSampleMode ? null : writeError}
      emptyIssueWarning={isSampleMode ? null : emptyIssueWarning}
      driftSummary={isSampleMode ? null : driftSummary}
      driftActionNotice={isSampleMode ? null : driftActionNotice}
      confluenceWarning={isSampleMode ? null : confluenceWarning}
      mcpSnippet={isSampleMode ? activeSample.mcpSnippet : mcpSnippet}
      mcpUri={isSampleMode ? activeSample.mcpUri : mcpUri}
      mcpTokenCount={isSampleMode ? activeSample.mcpTokenCount : mcpTokenCount}
      monthlyAudits={monthlyAudits}
      monthlyDriftsCaught={monthlyDriftsCaught}
      onRunAudit={handleRunAudit}
      onRetryConfluence={handleRunAudit}
      onLoadSample={handleLoadSample}
      onExitSample={handleExitSample}
      onApplyGwt={handleApplyGwt}
      onRelockBaseline={handleRelockBaseline}
      onPostDriftComment={handlePostDriftComment}
    />
  );
}

if (typeof window !== "undefined") {
  const reconciler =
    (ForgeReconciler as unknown as { default?: { render: (el: React.ReactNode) => void }; render?: (el: React.ReactNode) => void })
      .default ??
    (ForgeReconciler as unknown as { render?: (el: React.ReactNode) => void });
  reconciler.render?.(
    <React.StrictMode>
      <ScopeRivetApp />
    </React.StrictMode>
  );
}
