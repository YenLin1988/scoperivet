// Write the drafted criteria back, re-audit what Jira would return, and compare.
import test from "node:test";
import assert from "node:assert/strict";
import { runReadinessAudit, draftGivenWhenThen, splitScopeRivetSection, detectTopic } from "../src/engine/index";
import { adfToPlainText, safeAppendScopeRivet } from "../src/backend/adfUtils";

const CASES = [
  { topic: "password_reset", summary: "Password reset by email", description: "As a user I want to reset my password so that I can sign in again." },
  { topic: "csv_export", summary: "Export invoices to CSV", description: "Finance needs a CSV export of invoices." },
  { topic: "file_upload", summary: "Upload a profile photo", description: "Users can upload a photo to their profile." },
  { topic: "search", summary: "Search customers by name", description: "Support agents search the customer list." },
  { topic: "generic", summary: "Save notification preferences", description: "Users can change which notifications they receive." },
];

const edge = (r: ReturnType<typeof runReadinessAudit>) => r.gaps.find((g) => g.id === "edge_cases")!;
const paragraph = (text: string) => ({
  type: "doc",
  version: 1,
  content: text ? [{ type: "paragraph", content: [{ type: "text", text }] }] : [],
});

for (const c of CASES) {
  for (const description of [c.description, "", `${c.description} It should be fast and easy.`]) {
    test(`write-back re-audit: ${c.topic} (${description.length} chars)`, () => {
      assert.equal(detectTopic(c.summary, description).id, c.topic);
      const input = { issueKey: "T-1", summary: c.summary, description };
      const before = runReadinessAudit(input);
      const draft = draftGivenWhenThen(input, before);
      const doc = safeAppendScopeRivet(paragraph(description) as never, draft.criteria).doc;
      const stored = adfToPlainText(doc);
      assert.equal(splitScopeRivetSection(stored).criteria.length, 4);
      const after = runReadinessAudit({ ...input, description: stored });
      assert.equal(edge(after).status, "PASS", edge(after).summary);
      assert.ok(after.score >= before.score, `${after.score} < ${before.score}`);
    });
  }
}

test("edited reset-link lifetime keeps Edge Cases passing", () => {
  const input = { issueKey: "T-1", ...CASES[0] };
  const draft = draftGivenWhenThen(input, runReadinessAudit(input));
  const text = draft.formattedBlock.replace("30 minutes", "10 minutes");
  assert.equal(edge(runReadinessAudit({ ...input, description: text })).status, "PASS");
});

test("synonym wording of boundary cases is recognised", () => {
  for (const description of [
    "Unknown email addresses get the same reply. Old links that are no longer valid are refused. Users are throttled after too many tries.",
    "An address that does not exist is ignored. A link already been used is rejected.",
    "Accounts not found show nothing sensitive. Links expire. Repeated requests are rate-limited.",
  ]) {
    const result = runReadinessAudit({ issueKey: "T-1", summary: "Password reset", description });
    assert.equal(edge(result).status, "PASS", description);
  }
});

test("a ticket with no boundary wording is still MISSING", () => {
  const result = runReadinessAudit({ issueKey: "T-1", ...CASES[0] });
  assert.equal(edge(result).status, "MISSING");
});
