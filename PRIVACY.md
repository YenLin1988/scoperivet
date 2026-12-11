# Privacy Policy — ScopeRivet

- **Effective Date:** December 9, 2026
- **App Name:** ScopeRivet (`ScopeRivet - Spec & Rovo MCP`)
- **Publisher / Developer:** Yen-Che Lin
- **Privacy & Security Contact:** [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com)
- **Hosting Architecture:** 100% Free · Runs on Atlassian (Atlassian Forge) · Zero External Egress

---

## 1. Overview & Core Privacy Commitments

ScopeRivet is a **100% Free** Atlassian Forge app that helps software teams audit Jira ticket specification readiness, draft `Given-When-Then` acceptance criteria, detect scope drift, and generate token-lean `rovo:mcp` contracts for AI IDEs.

We designed ScopeRivet with a strict **Runs on Atlassian** and **Zero External Egress** architecture:

- **100% Free (No Billing Data):** ScopeRivet is completely free with no paid tiers, no paywalls, no usage caps, and no `app.licensing` module. We do not collect payment, billing, or subscription information.
- **Zero External Servers & Zero External Egress:** ScopeRivet runs entirely inside Atlassian's Forge platform. It makes **no outbound HTTP calls** to external servers, third-party databases, analytics services, or external AI APIs (no `@forge/llm`, no third-party LLM keys, no BYOK endpoints).
- **Deterministic Local Rules + Native Atlassian Rovo:** Jira Issue Panel readiness scoring, 3-Gap diagnostics, `Given-When-Then` drafting, and Scope Drift checks are executed by a deterministic local rule engine inside Atlassian Forge. Conversational sprint audits use Atlassian's native `rovo:agent` (`scrivet`), and IDE spec contracts use Atlassian's native `rovo:mcp`.
- **Human-in-the-Loop:** ScopeRivet generates drafts and warnings for human review only. It never modifies your Jira issues automatically without an explicit user action and never blocks Jira workflow transitions.

---

## 2. Data We Access and Process

When installed on your Atlassian Cloud site, ScopeRivet accesses only the minimum data required to provide its features, strictly within Atlassian's Forge runtime:

| Data Category | Source | Purpose |
| :--- | :--- | :--- |
| **Jira Issue Content** | Issue key, summary, description, and basic issue metadata | Compute 0–100 readiness scores, identify Edge Cases / Error States / Acceptance Criteria gaps, draft `Given-When-Then` criteria, detect Scope Drift, and build `≤ 1,500`-token MCP spec contracts. |
| **Linked Confluence Pages (Optional)** | Confluence pages linked to a Jira issue (read-only, only when app permissions allow) | Cross-check linked specification context for ambiguities. If unavailable or unpermitted, ScopeRivet degrades gracefully to Jira-only auditing. |
| **User-Initiated Jira Writes** | Triggered only when a user clicks **Apply Given-When-Then to Description** or **Post Drift Warning Comment** | Safely append a clearly marked ScopeRivet `Given-When-Then` section to the Jira Description (preserving existing text) or post a Scope Drift warning comment on that issue. |
| **Sample Preview Mode (`DEMO-101`)** | Built-in static, non-personal sample story | Allows read-only preview of ScopeRivet without reading or modifying any real Jira issue. |

---

## 3. Data We Store (Tenant-Isolated Atlassian Forge Storage)

ScopeRivet does **not** maintain any external database. All persisted app data is stored exclusively inside your Atlassian Cloud tenant's **Atlassian Forge Storage**:

1. **Sprint Lock Baselines & Audit Snapshots:** When you audit or lock a Jira issue baseline, ScopeRivet stores the specification snapshot hash, readiness score, matched rule codes, and structured baseline requirement / acceptance-criteria excerpts derived from the Jira issue description so that future Scope Drift comparisons can detect changes.
   - *Important Transparency Notice:* Because baseline excerpts are derived from text your team enters into Jira issue descriptions, those records may contain whatever business text or personal information (PII) users include in their Jira tickets. All such data remains strictly inside your Atlassian-managed Forge Storage tenant and is never transmitted externally.
2. **Site-Local Monthly Usage Insights:** ScopeRivet maintains simple UTC monthly aggregate counters (`monthlyAudits` and `monthlyDriftsCaught`) in your site's Forge Storage solely to display local insights in the Issue Panel footer. These counters are never transmitted outside your Atlassian site and are never used to gate or limit features.

---

## 4. Data Residency, Security, and Subprocessors

- **Runs on Atlassian:** All compute and storage occur within Atlassian's managed Forge infrastructure, inheriting Atlassian Cloud's security controls, encryption in transit and at rest, tenant isolation, and data residency framework.
- **No External Subprocessors:** ScopeRivet uses **no external subprocessors** outside of Atlassian (Atlassian Forge, Jira Cloud, Confluence Cloud, and Atlassian Rovo).
- **No Sale or Model Training:** We never sell, rent, share, or disclose customer data to third parties, and we never use customer Jira or Confluence content to train external AI models.
- **External AI IDEs (User-Initiated):** If a user manually copies an MCP prompt snippet or invokes `rovo:mcp` from an external AI IDE (such as Cursor or Claude Code), that interaction is initiated and controlled directly by the user under their own IDE and Atlassian account settings, not by ScopeRivet's backend.

---

## 5. Data Retention and Deletion

- **Retention:** Baseline snapshots and local monthly counters are retained in your Atlassian Forge Storage only for as long as ScopeRivet remains installed on your site, or until overwritten by a subsequent audit or baseline re-lock.
- **Deletion upon Uninstallation:** Uninstalling ScopeRivet from your Atlassian Cloud site immediately revokes the app's access to your Jira and Confluence data, and Atlassian Forge automatically manages tenant storage cleanup in accordance with Atlassian's Forge data lifecycle policies.
- **Direct Requests:** If you need assistance confirming data handling or deletion, contact us at [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com).

---

## 6. GDPR, CCPA, and Your Privacy Rights

For customer data processed within Atlassian Cloud (including under the EU/UK GDPR and California CCPA/CPRA):

- **Roles:** Your organization (the Atlassian site owner/administrator) is the **Data Controller** of your Jira and Confluence content. ScopeRivet's publisher (`Yen-Che Lin`) has no direct remote access to your tenant-isolated Forge Storage data.
- **Exercising Rights:** End users seeking access, correction, export, or deletion of personal data contained in Jira issues should contact their organization's Atlassian site administrator. Site administrators may uninstall the app at any time or contact [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com) for privacy support.

---

## 7. Changes to This Policy

We may update this Privacy Policy from time to time to reflect app improvements or regulatory updates. Any material changes will be published on this page with an updated Effective Date.

---

## 8. Contact Us

- **Publisher:** Yen-Che Lin
- **Email (Privacy & Security):** [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com)
- **Related Pages:** [Terms of Use](https://yenlin1988.github.io/scoperivet/TERMS) · [Support](https://yenlin1988.github.io/scoperivet/SUPPORT)
