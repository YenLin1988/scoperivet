import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  CONFLUENCE_UNAVAILABLE_WARNING,
  runReadinessAudit,
} from "../src/engine/readinessEngine.ts";
import {
  SCOPERIVET_SECTION_HEADING,
  draftGivenWhenThen,
  hasExistingScopeRivetBlock,
} from "../src/engine/gwtBuilder.ts";
import { adfToPlainText, safeAppendScopeRivet } from "../src/backend/adfUtils.ts";
import {
  createBaseline,
  detectScopeDrift,
  formatDriftComment,
  recordLocalAudit,
  recordLocalDrift,
} from "../src/engine/driftGuard.ts";
import {
  MAX_MCP_TOKENS,
  ROVO_TAG,
  buildMcpContract,
} from "../src/engine/mcpContract.ts";
import { plainTextToAdf } from "../src/backend/adfUtils.ts";
import { SAMPLE_DEMO_101 } from "../src/frontend/sampleDemo101.ts";

const ROOT = path.resolve(import.meta.dirname, "..");

test("readinessEngine: DEMO-101 raw scores Blocked and jumps to Ready for Sprint after GWT", () => {
  const before = runReadinessAudit({
    issueKey: SAMPLE_DEMO_101.issueKey,
    summary: SAMPLE_DEMO_101.summary,
    description: SAMPLE_DEMO_101.rawDescription,
  });

  assert.equal(before.gaps.length, 3);
  assert.equal(before.band, "Blocked");
  assert.ok(before.score < 50, `Expected Blocked score < 50, got ${before.score}`);
  assert.ok(before.durationMs < 2000, `Audit should be < 2000ms, got ${before.durationMs}`);
  assert.deepEqual(
    before.gaps.map((g) => g.status),
    ["MISSING", "MISSING", "GAP"]
  );

  const draft = draftGivenWhenThen(
    {
      issueKey: SAMPLE_DEMO_101.issueKey,
      summary: SAMPLE_DEMO_101.summary,
      description: SAMPLE_DEMO_101.rawDescription,
    },
    before
  );
  assert.ok(draft.criterionCount >= 3 && draft.criterionCount <= 4);

  const appended = safeAppendScopeRivet(SAMPLE_DEMO_101.rawDescription, draft.criteria);
  assert.equal(appended.status, "APPENDED");

  const after = runReadinessAudit({
    issueKey: SAMPLE_DEMO_101.issueKey,
    summary: SAMPLE_DEMO_101.summary,
    description: adfToPlainText(appended.doc),
  });

  assert.equal(after.band, "Ready for Sprint");
  assert.ok(after.score >= 80, `Expected Ready score >= 80, got ${after.score}`);
  assert.deepEqual(
    after.gaps.map((g) => g.status),
    ["PASS", "PASS", "PASS"]
  );
});

test("readinessEngine: handles empty ticket context and Confluence partial fallback", () => {
  const res = runReadinessAudit({
    issueKey: "PROJ-2",
    summary: "Fix bug",
    description: "",
    confluenceUnavailable: true,
  });
  assert.equal(res.isEmptyContext, true);
  assert.equal(res.confluenceWarning, CONFLUENCE_UNAVAILABLE_WARNING);
  assert.equal(res.band, "Blocked");
});

test("safeAppendScopeRivet: keeps original nodes and enforces 2-step confirmation on update", () => {
  const original = {
    type: "doc",
    version: 1,
    content: [
      { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "Keep this bullet." }] }] }] },
    ],
  };
  const first = safeAppendScopeRivet(original, ["Given A, When B, Then C."]);
  assert.equal(first.status, "APPENDED");
  assert.deepEqual(first.doc.content[0], original.content[0]);
  assert.equal(hasExistingScopeRivetBlock(adfToPlainText(first.doc)), true);
  assert.equal(JSON.stringify(first.doc).includes("<!--"), false);
  assert.equal(JSON.stringify(first.doc).includes("###"), false);

  const blocked = safeAppendScopeRivet(first.doc, ["Given X, When Y, Then Z."]);
  assert.equal(blocked.status, "REQUIRES_CONFIRMATION");

  const after = { type: "paragraph", content: [{ type: "text", text: "Added by a human afterwards." }] };
  const updated = safeAppendScopeRivet(
    { ...first.doc, content: [...first.doc.content, after] },
    ["Given X, When Y, Then Z."],
    { confirmReplace: true }
  );
  assert.equal(updated.status, "UPDATED");
  const text = adfToPlainText(updated.doc);
  assert.ok(text.includes("Keep this bullet.") && text.includes("Added by a human afterwards."));
  assert.ok(text.includes("Given X") && !text.includes("Given A"));
  assert.equal(text.split(SCOPERIVET_SECTION_HEADING).length - 1, 1);
});

test("safeAppendScopeRivet: replaces a legacy comment-marker block", () => {
  const legacy = [
    "Original.",
    "<!-- SCOPERIVET:GWT:START -->",
    "### ScopeRivet Acceptance Criteria (Given-When-Then)",
    "_Drafted by ScopeRivet (deterministic local rules) for human review._",
    "1. Given A, When B, Then C.",
    "<!-- SCOPERIVET:GWT:END -->",
  ].join("\n");
  const updated = safeAppendScopeRivet(plainTextToAdf(legacy), ["Given X, When Y, Then Z."], {
    confirmReplace: true,
  });
  const text = adfToPlainText(updated.doc);
  assert.ok(text.startsWith("Original."));
  assert.equal(text.includes("<!--") || text.includes("Given A"), false);
});

test("driftGuard: markdown -> ADF -> text round trip is not drift, an edited criterion is", () => {
  const markdown = [
    "## Goal",
    "- Users can reset a password.",
    "",
    "<!-- SCOPERIVET:GWT:START -->",
    "### ScopeRivet Acceptance Criteria (Given-When-Then)",
    "_Drafted by ScopeRivet (deterministic local rules) for human review._",
    "1. Given A, When B, Then it expires within 30 minutes.",
    "2. Given C, When D, Then E.",
    "<!-- SCOPERIVET:GWT:END -->",
  ].join("\n");
  const baseline = createBaseline("RT-1", markdown);
  const readBack = adfToPlainText(plainTextToAdf(markdown));
  assert.equal(detectScopeDrift(baseline, readBack).hasDrift, false);

  const clean = safeAppendScopeRivet(plainTextToAdf("## Goal\n- Users can reset a password."), [
    "Given A, When B, Then it expires within 30 minutes.",
    "Given C, When D, Then E.",
  ]);
  assert.equal(detectScopeDrift(baseline, adfToPlainText(clean.doc)).hasDrift, false);

  const edited = detectScopeDrift(baseline, readBack.replace("30 minutes", "60 minutes"));
  assert.equal(edited.hasDrift, true);
  assert.equal(edited.editedCriteriaCount, 1);
});

test("drafts: password reset ticket gets relevant, grammatical criteria", () => {
  const input = { issueKey: "SRT-1", summary: "Password reset by email", description: "Users need to reset it." };
  const audit = runReadinessAudit(input);
  const block = draftGivenWhenThen(input, audit).formattedBlock;
  assert.ok(block.includes("reset link"));
  assert.equal(/10,000|0 items|they password|<!--|###/.test(block), false);
  assert.equal(audit.gaps.some((g) => g.summary.includes("row")), false);
});

test("driftGuard: detects scope drift accurately and tracks local UTC monthly usage with zero caps", () => {
  const baseDesc = [
    "Export invoices as CSV for billing users.",
    "1. Given matching rows <= 10,000, When Export clicked, Then CSV downloads within 3s.",
  ].join("\n");

  const baseline = createBaseline("PROJ-101", baseDesc, "2026-12-10T00:00:00.000Z");
  const clean = detectScopeDrift(baseline, baseDesc);
  assert.equal(clean.hasDrift, false);
  assert.equal(clean.summary, null);

  const driftedDesc = [
    "Export invoices as CSV for billing users.",
    "Also add PDF export with custom company watermark.",
    "1. Given matching rows <= 50,000, When Export clicked, Then CSV downloads within 3s.",
  ].join("\n");

  const drift = detectScopeDrift(baseline, driftedDesc);
  assert.equal(drift.hasDrift, true);
  assert.equal(drift.addedRequirements.length, 1);
  assert.equal(drift.editedCriteriaCount, 1);
  assert.ok(drift.summary?.includes("Scope Drift Detected"));

  const comment = formatDriftComment("PROJ-101", drift);
  assert.ok(comment.includes("[ScopeRivet] Scope Drift Warning for PROJ-101"));

  // Local monthly usage rollover & unlimited increments
  const dec = new Date("2026-12-10T05:00:00.000Z");
  let usage = recordLocalAudit(null, dec);
  usage = recordLocalAudit(usage, dec);
  usage = recordLocalDrift(usage, dec);
  assert.equal(usage.monthUtc, "2026-12");
  assert.equal(usage.monthlyAudits, 2);
  assert.equal(usage.monthlyDriftsCaught, 1);

  const jan = new Date("2027-01-01T00:01:00.000Z");
  const rolled = recordLocalAudit(usage, jan);
  assert.equal(rolled.monthUtc, "2027-01");
  assert.equal(rolled.monthlyAudits, 1);
  assert.equal(rolled.monthlyDriftsCaught, 0);
});

test("mcpContract: guarantees <= 1,500 tokens even on huge inputs", () => {
  const audit = runReadinessAudit({
    issueKey: "PROJ-999",
    summary: "Huge spec " + "details ".repeat(500),
    description: "Requirement line.\n".repeat(400),
  });

  const hugeCriteria = Array.from({ length: 12 }, (_, idx) =>
    `${idx + 1}. Given a very long context ${"word ".repeat(80)}, When triggered, Then verify output within 2000ms.`
  );

  const contract = buildMcpContract({
    issueKey: "PROJ-999",
    summary: "Huge spec " + "details ".repeat(500),
    audit,
    givenWhenThen: hugeCriteria,
    drift: null,
  });

  assert.equal(contract.payload.rovoTag, ROVO_TAG);
  assert.equal(contract.mcpUri, "rovo-mcp://scrivet/issue/PROJ-999");
  assert.ok(
    contract.tokenCount <= MAX_MCP_TOKENS,
    `Expected <= ${MAX_MCP_TOKENS} tokens, got ${contract.tokenCount}`
  );
  assert.equal(contract.trimmed, true);
});

test("static compliance: dual manifests, scrivet tag, zero egress, zero purple, zero paid licensing", () => {
  const appA = fs.readFileSync(path.join(ROOT, "manifest.app-a.yml"), "utf8");
  const appB = fs.readFileSync(path.join(ROOT, "manifest.app-b.yml"), "utf8");
  const active = fs.readFileSync(path.join(ROOT, "manifest.yml"), "utf8");

  for (const [name, content] of [
    ["manifest.app-a.yml", appA],
    ["manifest.app-b.yml", appB],
    ["manifest.yml", active],
  ]) {
    assert.match(content, /tag:\s*scrivet\b/, `${name} must set app.rovo.tag to scrivet`);
  }

  const idA = appA.match(/id:\s*(.+)/)?.[1]?.trim();
  const idB = appB.match(/id:\s*(.+)/)?.[1]?.trim();
  assert.ok(idA && idB && idA !== idB, "App A and App B must have isolated distinct App IDs");

  // Build forbidden patterns dynamically so this test file itself stays clean of literal triggers
  const forbidden = [
    "app." + "licensing",
    "external." + "fetch",
    "@forge/" + "llm",
    "ax" + "ios",
    'appearance="disc' + 'overy"',
    'appearance="n' + 'ew"',
  ];

  const filesToScan = [
    "manifest.yml",
    "manifest.app-a.yml",
    "manifest.app-b.yml",
    "package.json",
    "skill.md",
    "src/engine/readinessEngine.ts",
    "src/engine/gwtBuilder.ts",
    "src/engine/driftGuard.ts",
    "src/engine/mcpContract.ts",
    "src/frontend/ScopeRivetPanel.tsx",
    "src/frontend/sampleDemo101.ts",
  ];

  for (const rel of filesToScan) {
    const text = fs.readFileSync(path.join(ROOT, rel), "utf8");
    for (const token of forbidden) {
      assert.equal(text.includes(token), false, `Forbidden token found in ${rel}`);
    }
    assert.equal(/\bfetch\s*\(/.test(text), false, `External fetch call found in ${rel}`);
  }
});
