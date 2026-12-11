# Terms of Use (EULA) — ScopeRivet

- **Effective Date:** December 9, 2026
- **App Name:** ScopeRivet (`ScopeRivet - Spec & Rovo MCP`)
- **Publisher / Developer:** Yen-Che Lin
- **Support & Legal Contact:** [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com)
- **Pricing & Architecture:** 100% Free · Runs on Atlassian (Atlassian Forge) · Zero External Egress

---

## 1. Acceptance of Terms

By installing, accessing, or using **ScopeRivet** ("the App") on an Atlassian Cloud site, you ("Customer" or "you") agree to be bound by these Terms of Use ("Terms"). If you are installing or using the App on behalf of an organization, you represent that you have authority to bind that organization to these Terms.

Your use of the App is also subject to the applicable Atlassian Marketplace Terms of Use and Atlassian Cloud Terms of Service.

---

## 2. 100% Free License & Scope of Use

- **100% Free Listing:** ScopeRivet is provided **100% free of charge** on the Atlassian Marketplace, with unlimited usage, no paid tiers, no subscriptions, no paywalls, and no `app.licensing` fees.
- **License Grant:** Subject to these Terms, Yen-Che Lin grants you a non-exclusive, non-transferable, revocable, worldwide, royalty-free license to install and use ScopeRivet within your Atlassian Cloud environment for your internal business or software development purposes.

---

## 3. Architecture & Zero External Egress

ScopeRivet is built entirely on **Atlassian Forge** (`Runs on Atlassian`):

- Jira Issue Panel specification scoring, 3-Gap checks, `Given-When-Then` drafting, and Scope Drift detection run via a **deterministic local rule engine** inside Atlassian Forge.
- Conversational sprint audits run via Atlassian's native `rovo:agent` (`scrivet`), and IDE specification contracts are exposed via Atlassian's native `rovo:mcp`.
- ScopeRivet operates with **Zero External Egress**: it does not call external servers, third-party databases, `@forge/llm`, or external AI APIs.

---

## 4. Human Review Boundary & Customer Responsibilities

- **Drafted for Human Review:** All readiness scores, gap diagnostics, `Given-When-Then` acceptance criteria drafts, Scope Drift warnings, and MCP contract snippets are informational decision-support aids drafted for human review. ScopeRivet does **not** automatically block Jira workflow transitions.
- **Safe Append & User Confirmation:** Clicking **Apply Given-When-Then to Description** appends a clearly bounded ScopeRivet section to the end of your Jira issue description while preserving existing text, and prompts for confirmation before replacing an existing ScopeRivet section. You remain solely responsible for reviewing, editing, and approving all changes applied to your Jira issues and comments.
- **Downstream IDE Usage:** If you copy MCP prompt snippets or connect an external AI IDE (such as Cursor or Claude Code) via `rovo:mcp` and companion `skill.md` files, you are solely responsible for reviewing and validating any code, tests, or outputs produced in your IDE.
- **Permissions & Acceptable Use:** You agree not to misuse the App, attempt to bypass Atlassian platform security controls, or use the App in violation of applicable laws.

---

## 5. Intellectual Property

- **Customer Data:** You retain 100% ownership and all rights to your Jira issues, Confluence pages, acceptance criteria, and any content processed or generated from your data.
- **App Ownership:** All rights, title, and interest in ScopeRivet (including its source code, deterministic rule definitions, documentation, and branding) remain the property of **Yen-Che Lin**, except for any companion files explicitly released under an open-source license in the public repository (which are governed by that repository's license).
- **Trademarks:** Atlassian, Jira, Confluence, Forge, and Rovo are trademarks of Atlassian Pty Ltd. ScopeRivet is an independent application and is not affiliated with or endorsed by Atlassian.

---

## 6. Privacy & Data Handling

Your use of ScopeRivet is governed by our [Privacy Policy](https://yenlin1988.github.io/scoperivet/PRIVACY), which explains how the App operates with Zero External Egress and stores baseline snapshots and local monthly counters exclusively within your Atlassian Forge Storage.

---

## 7. Disclaimer of Warranties

BECAUSE SCOPERIVET IS PROVIDED **100% FREE OF CHARGE**, THE APP IS PROVIDED **"AS IS"** AND **"AS AVAILABLE"** WITHOUT WARRANTIES OF ANY KIND, WHETHER EXPRESS, IMPLIED, OR STATUTORY, INCLUDING IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY, OR NON-INFRINGEMENT. WE DO NOT WARRANT THAT THE APP WILL BE UNINTERRUPTED, ERROR-FREE, OR THAT DETERMINISTIC SCORES OR DRAFTED CRITERIA WILL CATCH EVERY SOFTWARE DEFECT OR REQUIREMENT AMBIGUITY.

---

## 8. Limitation of Liability

TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, YEN-CHE LIN SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES, OR ANY LOSS OF PROFITS, REVENUE, DATA, OR BUSINESS INTERRUPTION ARISING OUT OF OR RELATED TO YOUR USE OF OR INABILITY TO USE THE APP. TO THE EXTENT ANY LIABILITY CANNOT BE EXCLUDED FOR A FREE APP, TOTAL AGGREGATE LIABILITY SHALL NOT EXCEED USD $50 (OR THE MINIMUM AMOUNT PERMITTED BY APPLICABLE LAW). NOTHING IN THESE TERMS EXCLUDES LIABILITY THAT CANNOT BE EXCLUDED UNDER APPLICABLE LAW.

---

## 9. Termination & Uninstallation

You may stop using ScopeRivet and uninstall it from your Atlassian Cloud site at any time via Atlassian's Manage Apps console. We reserve the right to modify, suspend, or discontinue the App with reasonable notice where practicable. Sections 5, 7, 8, and 10 survive termination.

---

## 10. Governing Law & Contact

These Terms are governed by the laws of Taiwan (Republic of China), without regard to conflict-of-law principles, except where mandatory local consumer or commercial laws apply.

- **Publisher:** Yen-Che Lin
- **Email:** [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com)
- **Related Pages:** [Privacy Policy](https://yenlin1988.github.io/scoperivet/PRIVACY) · [Support](https://yenlin1988.github.io/scoperivet/SUPPORT)
