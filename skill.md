---
name: scoperivet-mcp
description: "Consume ScopeRivet Jira spec readiness contracts (<= 1,500 tokens) and flag scope drift via Atlassian Forge rovo:mcp (tag: scrivet) inside Cursor, Claude Code, or Codex."
version: "1.0.0"
rovo_tag: "scrivet"
---

# ScopeRivet IDE Skill (`rovo:mcp`)

Use this skill before implementing any Jira ticket audited by **ScopeRivet** (`app.rovo.tag: scrivet`).
ScopeRivet runs 100% on Atlassian Forge with deterministic local rules and zero external egress.

## Available MCP Tools

1. `get_issue_spec_contract(issueKey: string)`
   - Returns a token-budgeted JSON contract (`<= 1,500 tokens`) containing:
     - `readiness.score` (`0–100`) and `readiness.band` (`Ready for Sprint` | `Needs Clarification` | `Blocked`)
     - Fixed 3-Gap checklist (`edge_cases`, `error_states`, `acceptance_criteria`) with deterministic rule codes
     - `givenWhenThen`: testable acceptance criteria drafted for human review
     - `scopeDrift`: whether the Jira Description changed after Sprint Lock
   - Resource URI format: `rovo-mcp://scrivet/issue/<ISSUE_KEY>`

2. `flag_scope_drift(issueKey: string, postComment?: boolean)`
   - Compares the live Jira Description against the Sprint Baseline stored in Forge Storage.
   - Set `postComment: true` only when the developer confirms posting a standardized Scope Drift warning comment to Jira.

## Workflow Rules for AI Coding Agents

1. **Pull the contract first**: Call `get_issue_spec_contract` with the Jira issue key (or paste the copied MCP Prompt Snippet from the Jira Issue Panel).
2. **Respect the readiness score**:
   - If `readiness.score < 80` (`Blocked` or `Needs Clarification`), list every `MISSING` and `GAP` item to the developer before writing production code.
   - Never silently invent undocumented business rules.
3. **Implement against Given-When-Then**:
   - Map each `Given / When / Then` criterion directly to unit or integration test cases.
   - Cover empty states, max-size limits, permission errors, timeouts, and retry fallbacks explicitly.
4. **Check for Scope Drift before opening a PR**:
   - Call `flag_scope_drift(issueKey)` before finalizing code.
   - If `scopeDrift.detected === true`, pause and ask the developer whether to align implementation with the updated spec or post a drift warning comment.
5. **Stay within token budget**:
   - ScopeRivet guarantees every MCP payload is `<= 1,500 tokens` (`trimmed: true` when auto-compacted). Do not request raw full-page Confluence dumps unless explicitly needed.

## Example Prompt (Cursor / Claude Code)

```text
Load the ScopeRivet spec contract for PROJ-101 via get_issue_spec_contract(issueKey="PROJ-101").
Verify readiness score >= 80, implement every Given-When-Then criterion with unit tests, and run flag_scope_drift before finishing.
```

## Compliance & Privacy

- **100% Free · Runs on Atlassian · Zero external calls**
- Maintainer: Yen-Che Lin (`novacraftlabs.tw@gmail.com`)
- Terms: `https://yenlin1988.github.io/scoperivet/TERMS`
- Privacy: `https://yenlin1988.github.io/scoperivet/PRIVACY`
