import test from "node:test";
import assert from "node:assert/strict";

import { adfToPlainText, buildCommentAdf, plainTextToAdf, type AdfDoc } from "../src/backend/adfUtils.ts";
import {
  ERROR_WRITE_FAILED,
  baselineStorageKey,
  createScopeRivetService,
  monthlyUsageStorageKey,
  type AtlassianAdapter,
  type JiraIssueContext,
  type StorageAdapter,
} from "../src/backend/panelService.ts";
import {
  CONFLUENCE_UNAVAILABLE_WARNING,
  EMPTY_ISSUE_WARNING,
} from "../src/engine/readinessEngine.ts";
import { MAX_MCP_TOKENS } from "../src/engine/mcpContract.ts";
import { SAMPLE_DEMO_101 } from "../src/frontend/sampleDemo101.ts";

function createInMemoryHarness(initialIssues: Record<string, JiraIssueContext>, opts?: {
  confluenceSummary?: string;
  confluenceUnavailable?: boolean;
  failWrite?: boolean;
  failComment?: boolean;
}) {
  const store = new Map<string, unknown>();
  const issues = new Map<string, JiraIssueContext>(
    Object.entries(initialIssues).map(([k, v]) => [k, { ...v }])
  );
  const postedComments: Array<{ issueKey: string; text: string }> = [];
  let writeCount = 0;

  const storage: StorageAdapter = {
    async get<T>(key: string): Promise<T | undefined> {
      return store.get(key) as T | undefined;
    },
    async set<T>(key: string, value: T): Promise<void> {
      store.set(key, structuredClone(value));
    },
  };

  const atlassian: AtlassianAdapter = {
    async getIssue(issueKey: string): Promise<JiraIssueContext> {
      const issue = issues.get(issueKey);
      if (!issue) throw new Error(`Missing issue ${issueKey}`);
      return { ...issue };
    },
    async getConfluenceSummary(_pageIds: string[]) {
      return {
        summary: opts?.confluenceSummary ?? "",
        unavailable: Boolean(opts?.confluenceUnavailable),
      };
    },
    async updateIssueDescription(issueKey: string, description: AdfDoc): Promise<void> {
      if (opts?.failWrite) {
        throw new Error("HTTP 403 Forbidden: missing Edit Issues permission");
      }
      writeCount += 1;
      const current = issues.get(issueKey);
      if (!current) throw new Error(`Missing issue ${issueKey}`);
      issues.set(issueKey, {
        ...current,
        descriptionText: adfToPlainText(description),
        descriptionAdf: description,
      });
    },
    async addIssueComment(issueKey: string, commentText: string): Promise<void> {
      if (opts?.failComment) {
        throw new Error("HTTP 403 Forbidden: missing Add Comments permission");
      }
      postedComments.push({ issueKey, text: commentText });
    },
  };

  return {
    store,
    issues,
    postedComments,
    getWriteCount: () => writeCount,
    service: createScopeRivetService({
      storage,
      atlassian,
      now: () => new Date("2026-12-11T12:00:00.000Z"),
    }),
  };
}

test("TC-A02 & TC-A03: deterministic <2s audit produces identical scores and 3 sorted gap cards", async () => {
  const harness = createInMemoryHarness({
    "BILL-42": {
      issueKey: "BILL-42",
      summary: "Add CSV export button to invoice table",
      descriptionText:
        "Users want to export invoices as CSV from the billing page. Make sure it works fast and looks clean.",
      linkedConfluencePageIds: [],
    },
  });

  const first = await harness.service.runAudit("BILL-42");
  const second = await harness.service.runAudit("BILL-42");

  assert.equal(first.score, second.score);
  assert.equal(first.band, second.band);
  assert.deepEqual(first.gaps, second.gaps);
  assert.equal(first.draftedGwt, second.draftedGwt);
  assert.ok(first.durationMs < 2000, `Expected <2000ms, got ${first.durationMs}`);
  assert.equal(first.gaps.length, 3);
  assert.deepEqual(
    first.gaps.map((g) => g.status),
    ["MISSING", "MISSING", "GAP"]
  );
  assert.equal(second.monthlyAudits, 2);
});

test("TC-A04: DEMO-101 sample preview is frozen read-only with 34->92 jump and 0 Jira/Storage writes", () => {
  assert.equal(SAMPLE_DEMO_101.issueKey, "DEMO-101");
  assert.equal(SAMPLE_DEMO_101.before.score, 34);
  assert.equal(SAMPLE_DEMO_101.before.band, "Blocked");
  assert.equal(SAMPLE_DEMO_101.after.score, 92);
  assert.equal(SAMPLE_DEMO_101.after.band, "Ready for Sprint");
  assert.ok(SAMPLE_DEMO_101.before.mcpTokenCount <= MAX_MCP_TOKENS);
  assert.ok(SAMPLE_DEMO_101.after.mcpTokenCount <= MAX_MCP_TOKENS);
  assert.equal(Object.isFrozen(SAMPLE_DEMO_101), true);
});

test("TC-A05 & TC-A06: empty issue warning and Confluence 403 partial fallback preserve Jira-only audit", async () => {
  const harness = createInMemoryHarness(
    {
      "TINY-1": {
        issueKey: "TINY-1",
        summary: "Fix UI",
        descriptionText: "",
        linkedConfluencePageIds: ["987654"],
      },
    },
    { confluenceUnavailable: true }
  );

  const res = await harness.service.runAudit("TINY-1");
  assert.equal(res.emptyIssueWarning, EMPTY_ISSUE_WARNING);
  assert.equal(res.confluenceWarning, CONFLUENCE_UNAVAILABLE_WARNING);
  assert.equal(res.gaps.length, 3);
  assert.equal(res.band, "Blocked");
});

test("TC-B01, TC-B02 & TC-B03: Safe Append preserves original text, enforces 2-step confirm, and locks baseline", async () => {
  const originalText = "Export invoices as CSV from the billing page.\nKeep original notes intact.";
  const harness = createInMemoryHarness({
    "BILL-101": {
      issueKey: "BILL-101",
      summary: "Add CSV export button to invoice table",
      descriptionText: originalText,
      linkedConfluencePageIds: [],
    },
  });

  // First apply: appends safely and locks baseline
  const firstApply = await harness.service.applyGwt("BILL-101");
  assert.equal(firstApply.status, "APPLIED");
  assert.equal(harness.getWriteCount(), 1);
  assert.ok(firstApply.audit);
  assert.equal(firstApply.audit!.band, "Ready for Sprint");
  assert.ok(firstApply.audit!.score >= 80);

  const savedDesc = harness.issues.get("BILL-101")!.descriptionText;
  assert.ok(savedDesc.startsWith(originalText));
  assert.ok(harness.store.has(baselineStorageKey("BILL-101")));

  // Second apply WITHOUT confirmReplace -> blocked, 0 writes
  const unconfirmed = await harness.service.applyGwt("BILL-101", { confirmReplace: false });
  assert.equal(unconfirmed.status, "REQUIRES_CONFIRMATION");
  assert.equal(harness.getWriteCount(), 1);

  // Freshly written and untouched: no drift, and the draft stays the same
  const reAudit = await harness.service.runAudit("BILL-101");
  assert.equal(reAudit.driftSummary, null);
  assert.equal(reAudit.draftedGwt, firstApply.audit!.draftedGwt);
  assert.equal(reAudit.hasExistingBlock, true);

  // Second apply WITH confirmReplace -> updates only ScopeRivet block
  const confirmed = await harness.service.applyGwt("BILL-101", { confirmReplace: true });
  assert.equal(confirmed.status, "APPLIED");
  assert.equal(harness.getWriteCount(), 2);
  assert.ok(harness.issues.get("BILL-101")!.descriptionText.startsWith(originalText));
});

test("TC-B04: missing Edit Issues permission returns persistent user-safe error with no raw HTTP codes", async () => {
  const harness = createInMemoryHarness(
    {
      "LOCK-7": {
        issueKey: "LOCK-7",
        summary: "Add export feature",
        descriptionText: "Users need CSV export quickly.",
        linkedConfluencePageIds: [],
      },
    },
    { failWrite: true }
  );

  const res = await harness.service.applyGwt("LOCK-7");
  assert.equal(res.status, "WRITE_FAILED");
  assert.equal(res.writeError, ERROR_WRITE_FAILED);
  assert.equal(res.writeError?.includes("403"), false);
  assert.equal(res.writeError?.includes("stack"), false);
  assert.equal(harness.store.has(baselineStorageKey("LOCK-7")), false);
});

test("TC-C01, TC-C02 & TC-C03: Scope Drift detection, Re-lock Baseline, and Post Drift Warning Comment", async () => {
  const harness = createInMemoryHarness({
    "DRIFT-5": {
      issueKey: "DRIFT-5",
      summary: "Add CSV export button to invoice table",
      descriptionText: "Export invoices as CSV for billing users.",
      linkedConfluencePageIds: [],
    },
  });

  await harness.service.applyGwt("DRIFT-5");

  // Mutate description after Sprint Lock
  const issue = harness.issues.get("DRIFT-5")!;
  harness.issues.set("DRIFT-5", {
    ...issue,
    descriptionText: `${issue.descriptionText}\nAlso support encrypted PDF export with custom logo.`,
  });

  // Panel initial load and audit detect drift
  const init = await harness.service.getInitialState("DRIFT-5");
  assert.equal(init.hasLockedBaseline, true);
  assert.ok(init.driftSummary?.includes("Scope Drift Detected"));

  const audited = await harness.service.runAudit("DRIFT-5");
  assert.ok(audited.driftSummary?.includes("Scope Drift Detected"));
  assert.equal(audited.monthlyDriftsCaught, 1);

  // Post standardized drift warning comment
  const commentRes = await harness.service.postDriftComment("DRIFT-5");
  assert.equal(commentRes.status, "POSTED");
  assert.equal(harness.postedComments.length, 1);
  assert.ok(harness.postedComments[0].text.includes("[ScopeRivet] Scope Drift Warning for DRIFT-5"));

  // Re-lock baseline clears drift
  const relock = await harness.service.relockBaseline("DRIFT-5");
  assert.equal(relock.status, "RELOCKED");
  assert.equal(relock.driftSummary, null);

  const afterRelock = await harness.service.getInitialState("DRIFT-5");
  assert.equal(afterRelock.driftSummary, null);
});

test("TC-C04: Local monthly insights allow 150+ audits with zero caps and match PRIVACY.md storage schema", async () => {
  const harness = createInMemoryHarness({
    "FREE-1": {
      issueKey: "FREE-1",
      summary: "Support bulk invoice archive",
      descriptionText: "Allow admins to archive old invoices.",
      linkedConfluencePageIds: [],
    },
  });

  let lastCount = 0;
  for (let i = 0; i < 150; i += 1) {
    const res = await harness.service.runAudit("FREE-1");
    lastCount = res.monthlyAudits;
  }
  assert.equal(lastCount, 150);

  // Verify stored keys strictly match docs/PRIVACY.md §3
  const keys = Array.from(harness.store.keys());
  assert.deepEqual(keys, [monthlyUsageStorageKey("2026-12")]);
  const storedUsage = harness.store.get(monthlyUsageStorageKey("2026-12")) as Record<string, unknown>;
  assert.deepEqual(Object.keys(storedUsage).sort(), [
    "monthUtc",
    "monthlyAudits",
    "monthlyDriftsCaught",
  ]);
});

test("TC-D02 & TC-D03: Rovo/MCP actions return <= 1,500 tokens contract and flag drift accurately", async () => {
  const harness = createInMemoryHarness({
    "MCP-9": {
      issueKey: "MCP-9",
      summary: "Huge spec " + "details ".repeat(300),
      descriptionText: "Requirement line for invoice export.\n".repeat(300),
      linkedConfluencePageIds: [],
    },
  });

  const contract = await harness.service.getIssueSpecContract("MCP-9");
  assert.equal(contract.mcpUri, "rovo-mcp://scrivet/issue/MCP-9");
  assert.ok(contract.tokenCount <= MAX_MCP_TOKENS);
  assert.equal(contract.contract.rovoTag, "scrivet");

  const driftCheck = await harness.service.flagScopeDrift("MCP-9", false);
  assert.equal(driftCheck.hasBaseline, false);
  assert.equal(driftCheck.drift.hasDrift, false);
});

test("adfUtils: round-trips ScopeRivet markers and comments cleanly", () => {
  const text = [
    "Original summary paragraph.",
    "<!-- SCOPERIVET:GWT:START -->",
    "### ScopeRivet Acceptance Criteria (Given-When-Then)",
    "1. Given A, When B, Then C.",
    "<!-- SCOPERIVET:GWT:END -->",
  ].join("\n");

  const adf = plainTextToAdf(text);
  assert.equal(adf.type, "doc");
  assert.equal(adf.version, 1);

  const roundTripped = adfToPlainText(adf);
  assert.ok(roundTripped.includes("Original summary paragraph."));
  assert.ok(roundTripped.includes("<!-- SCOPERIVET:GWT:START -->"));
  assert.ok(roundTripped.includes("<!-- SCOPERIVET:GWT:END -->"));
  assert.ok(roundTripped.includes("1. Given A, When B, Then C."));

  const commentAdf = buildCommentAdf("[ScopeRivet] Scope Drift Warning");
  assert.equal(commentAdf.type, "doc");
  assert.equal(adfToPlainText(commentAdf), "[ScopeRivet] Scope Drift Warning");
});
