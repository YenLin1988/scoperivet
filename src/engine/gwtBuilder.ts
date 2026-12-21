// Deterministic Given-When-Then Builder & Safe Append Guard
// The ScopeRivet section is identified by its heading (legacy HTML comment markers are still recognised).

import type { AuditInput, AuditResult } from "./readinessEngine";
import { detectTopic } from "./topic";

export const SCOPERIVET_BLOCK_START = "<!-- SCOPERIVET:GWT:START -->";
export const SCOPERIVET_BLOCK_END = "<!-- SCOPERIVET:GWT:END -->";
export const SCOPERIVET_SECTION_HEADING = "ScopeRivet Acceptance Criteria (Given-When-Then)";
export const SCOPERIVET_SECTION_NOTE =
  "Drafted by ScopeRivet (deterministic local rules) for human review.";

export interface GwtDraft {
  criteria: string[];
  formattedBlock: string;
  criterionCount: number;
  draftedForHumanReview: true;
}

const CRITERION_RE = /^(?:\d+[.)]\s*)?given\b/i;

function bareLine(line: string): string {
  return line.trim().replace(/^#{1,6}\s+/, "").replace(/^_(.*)_$/, "$1");
}

export function isScopeRivetScaffolding(line: string): boolean {
  const bare = bareLine(line);
  return (
    bare === SCOPERIVET_BLOCK_START ||
    bare === SCOPERIVET_BLOCK_END ||
    bare === SCOPERIVET_SECTION_HEADING ||
    bare === SCOPERIVET_SECTION_NOTE
  );
}

/** Splits plain description text into the user's own lines and the criteria inside the ScopeRivet section. */
export function splitScopeRivetSection(description: string): {
  hasSection: boolean;
  baseDescription: string;
  criteria: string[];
} {
  const base: string[] = [];
  const criteria: string[] = [];
  let inside = false;
  let hasSection = false;
  for (const line of (description ?? "").split("\n")) {
    const bare = bareLine(line);
    if (bare === SCOPERIVET_BLOCK_START || bare === SCOPERIVET_SECTION_HEADING) {
      inside = true;
      hasSection = true;
      continue;
    }
    if (inside) {
      if (!bare || bare === SCOPERIVET_SECTION_NOTE) continue;
      if (CRITERION_RE.test(bare)) {
        criteria.push(bare.replace(/^\d+[.)]\s*/, ""));
        continue;
      }
      inside = false;
      if (bare === SCOPERIVET_BLOCK_END) continue;
    }
    base.push(line);
  }
  return { hasSection, baseDescription: base.join("\n").trim(), criteria };
}

export function hasExistingScopeRivetBlock(description: string): boolean {
  return splitScopeRivetSection(description).hasSection;
}

export function formatGwtBlock(criteria: string[]): string {
  return [SCOPERIVET_SECTION_HEADING, ...criteria.map((c, i) => `${i + 1}. ${c}`)].join("\n");
}

export function draftGivenWhenThen(input: AuditInput, audit: AuditResult): GwtDraft {
  const summary = input.summary.trim().replace(/\.$/, "");
  const feature = summary ? `"${summary}"` : "the requested action";
  const topic = detectTopic(input.summary, input.description);
  let criteria: string[];

  if (topic.id === "csv_export") {
    criteria = [
      "Given a user with billing permission views matching records, When they trigger the CSV export, Then a valid UTF-8 CSV file with escaped commas and quotes downloads within 3 seconds for up to 10,000 rows.",
      "Given 0 matching records are present, When the user clicks Export CSV, Then no empty file downloads and an inline message states \"No matching records to export\".",
      "Given the filtered dataset exceeds 10,000 rows, When the user clicks Export CSV, Then the UI shows a clear row-limit warning and blocks duplicate clicks while in flight.",
      "Given the user lacks billing permission or export generation times out after 15 seconds, When the request fails, Then a non-dismissing error banner displays the failure reason and a Retry action.",
    ];
  } else if (topic.id === "password_reset") {
    criteria = [
      "Given a registered user on the sign-in page, When they request a password reset for their email address, Then a single-use reset link that expires within 30 minutes is sent within 60 seconds.",
      "Given the email address is not registered, When a reset is requested, Then the same neutral confirmation is shown and no account information is disclosed.",
      "Given the reset link is expired or already used, When the user opens it, Then an error message explains why and offers to request a new link.",
      "Given more than 5 reset requests for one address within 1 hour, When another request is submitted, Then it is rate-limited and the user is told when to retry.",
    ];
  } else if (topic.id === "file_upload") {
    criteria = [
      `Given an authorized user with a supported file, When they use ${feature}, Then the file is stored and confirmed within 10 seconds for files up to 10 MB.`,
      "Given the file is empty, larger than 10 MB or of an unsupported type, When the user selects it, Then an inline error names the rule that failed and nothing is stored.",
      "Given an upload is already in progress, When the user submits the same file again, Then the duplicate submission is blocked.",
      "Given the connection drops or the upload times out after 60 seconds, When the upload fails, Then an error message offers a Retry action.",
    ];
  } else if (topic.id === "search") {
    criteria = [
      `Given matching data exists, When the user uses ${feature}, Then matching results appear within 2 seconds with at most 50 items per page.`,
      "Given no results match, When the search completes, Then an empty state explains that nothing matched and keeps the query editable.",
      "Given a query with special characters or more than 200 characters, When it is submitted, Then it is safely escaped or rejected with an inline message.",
      "Given the search service fails or times out after 15 seconds, When the request ends, Then an error message offers a Retry action and keeps the query.",
    ];
  } else {
    criteria = [
      `Given an authorized user with valid input, When they use ${feature}, Then the result is saved and confirmed within 2 seconds.`,
      `Given required input for ${feature} is empty or invalid, When the user submits, Then an inline message names the problem and nothing is saved.`,
      "Given a request is already in flight, When the user submits it again, Then the duplicate submission is blocked.",
      `Given the user lacks permission or the operation times out after 15 seconds, When ${feature} fails, Then an error message explains the cause and offers a Retry action without losing input.`,
    ];
  }

  if (topic.id === "generic" && audit.vagueTermsFound.length > 0) {
    criteria[0] = `${criteria[0].replace(/\.$/, "")}, replacing subjective wording (${audit.vagueTermsFound.slice(0, 2).join(", ")}) with this measurable limit.`;
  }

  return {
    criteria,
    formattedBlock: formatGwtBlock(criteria),
    criterionCount: criteria.length,
    draftedForHumanReview: true,
  };
}
