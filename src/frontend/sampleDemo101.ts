// Read-only built-in Sample Unclear Ticket (DEMO-101)
// Pure B2B software spec (zero PII, zero Jira mutations). Matches DESIGN_SPEC.md Section 3.

import type { SpecGapItem } from "../engine/readinessEngine";

export interface SampleDemoState {
  issueKey: "DEMO-101";
  summary: string;
  rawDescription: string;
  before: {
    score: number;
    band: "Blocked";
    gaps: [SpecGapItem, SpecGapItem, SpecGapItem];
    draftedGwt: string;
    mcpSnippet: string;
    mcpUri: string;
    mcpTokenCount: number;
  };
  after: {
    score: number;
    band: "Ready for Sprint";
    gaps: [SpecGapItem, SpecGapItem, SpecGapItem];
    draftedGwt: string;
    mcpSnippet: string;
    mcpUri: string;
    mcpTokenCount: number;
  };
}

const DEMO_GWT_CRITERIA = [
  "1. Given a user with billing permission views matching invoices, When they click Export CSV, Then a valid UTF-8 CSV file with escaped commas and quotes downloads within 3 seconds for up to 10,000 rows.",
  "2. Given 0 matching invoices exist for the active filter, When the user clicks Export CSV, Then no empty file downloads and an inline message displays \"No matching invoices to export\".",
  "3. Given the filtered result exceeds 10,000 rows, When the user clicks Export CSV, Then the UI shows a row-limit warning and disables duplicate clicks while the request is in flight.",
  "4. Given the user lacks billing permission or export generation times out after 15 seconds, When the request fails, Then a persistent error banner explains the cause and offers a Retry action.",
].join("\n");

const DEMO_MCP_URI = "rovo-mcp://scrivet/issue/DEMO-101";

const DEMO_BEFORE_MCP_SNIPPET = JSON.stringify(
  {
    schema: "scoperivet.mcp.contract.v1",
    rovoTag: "scrivet",
    mcpUri: DEMO_MCP_URI,
    issueKey: "DEMO-101",
    summary: "Add CSV export button to invoice table",
    readiness: {
      score: 34,
      band: "Blocked",
      gaps: [
        { id: "edge_cases", status: "MISSING", ruleCode: "RULE-EC-02" },
        { id: "error_states", status: "MISSING", ruleCode: "RULE-ER-02" },
        { id: "acceptance_criteria", status: "GAP", ruleCode: "RULE-AC-02" },
      ],
    },
    tools: ["get_issue_spec_contract", "flag_scope_drift"],
  },
  null,
  2
);

const DEMO_AFTER_MCP_SNIPPET = JSON.stringify(
  {
    schema: "scoperivet.mcp.contract.v1",
    rovoTag: "scrivet",
    mcpUri: DEMO_MCP_URI,
    issueKey: "DEMO-101",
    summary: "Add CSV export button to invoice table",
    readiness: {
      score: 92,
      band: "Ready for Sprint",
      gaps: [
        { id: "edge_cases", status: "PASS", ruleCode: "RULE-EC-00" },
        { id: "error_states", status: "PASS", ruleCode: "RULE-ER-00" },
        { id: "acceptance_criteria", status: "PASS", ruleCode: "RULE-AC-00" },
      ],
    },
    givenWhenThen: DEMO_GWT_CRITERIA.split("\n"),
    scopeDrift: { detected: false, summary: null },
    tools: ["get_issue_spec_contract", "flag_scope_drift"],
  },
  null,
  2
);

export const SAMPLE_DEMO_101: Readonly<SampleDemoState> = Object.freeze<SampleDemoState>({
  issueKey: "DEMO-101",
  summary: "Add CSV export button to invoice table",
  rawDescription:
    "Users want to export invoices as CSV from the billing page. Make sure it works fast and looks clean.",
  before: {
    score: 34,
    band: "Blocked",
    gaps: [
      {
        id: "edge_cases",
        label: "Edge Cases",
        status: "MISSING",
        ruleCode: "RULE-EC-02",
        summary:
          "No behavior defined for 0 matching invoices, > 10,000-row exports, or special commas/quotes in customer names.",
        draftedForHumanReview: true,
      },
      {
        id: "error_states",
        label: "Error States",
        status: "MISSING",
        ruleCode: "RULE-ER-02",
        summary:
          "No fallback message or retry action if export generation times out or user lacks billing permission.",
        draftedForHumanReview: true,
      },
      {
        id: "acceptance_criteria",
        label: "Acceptance Criteria",
        status: "GAP",
        ruleCode: "RULE-AC-02",
        summary:
          "Subjective phrasing (\"works fast\", \"looks clean\") without testable Given-When-Then thresholds.",
        draftedForHumanReview: true,
      },
    ],
    draftedGwt: DEMO_GWT_CRITERIA,
    mcpSnippet: DEMO_BEFORE_MCP_SNIPPET,
    mcpUri: DEMO_MCP_URI,
    mcpTokenCount: 240,
  },
  after: {
    score: 92,
    band: "Ready for Sprint",
    gaps: [
      {
        id: "edge_cases",
        label: "Edge Cases",
        status: "PASS",
        ruleCode: "RULE-EC-00",
        summary: "Covers 0 matching invoices, 10,000-row cap, CSV escaping, and duplicate-click guard.",
        draftedForHumanReview: true,
      },
      {
        id: "error_states",
        label: "Error States",
        status: "PASS",
        ruleCode: "RULE-ER-00",
        summary: "Covers missing billing permission, 15-second timeout banner, and Retry action.",
        draftedForHumanReview: true,
      },
      {
        id: "acceptance_criteria",
        label: "Acceptance Criteria",
        status: "PASS",
        ruleCode: "RULE-AC-00",
        summary: "4 Given-When-Then items ready with measurable latency and row-limit assertions.",
        draftedForHumanReview: true,
      },
    ],
    draftedGwt: DEMO_GWT_CRITERIA,
    mcpSnippet: DEMO_AFTER_MCP_SNIPPET,
    mcpUri: DEMO_MCP_URI,
    mcpTokenCount: 385,
  },
});
