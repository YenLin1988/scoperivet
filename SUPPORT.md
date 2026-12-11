# Support & Security — ScopeRivet

- **App Name:** ScopeRivet (`ScopeRivet - Spec & Rovo MCP`)
- **Publisher / Developer:** Yen-Che Lin
- **Support & Security Email:** [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com)
- **Architecture:** 100% Free · Runs on Atlassian (Atlassian Forge) · Zero External Egress

---

## 1. How to Contact Support

If you encounter a bug, have a feature question, or need assistance installing or configuring ScopeRivet on Jira Cloud, please contact us:

- **Email:** [novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com)
- **Support Hours:** Monday – Friday, 09:00 – 18:00 (UTC+8, Asia/Taipei), excluding public holidays.
- **Target Response Time:**
  - General technical support & bug reports: within **2 business days**
  - Security & privacy reports: initial acknowledgment within **24 hours**

To help us resolve your request quickly, please include:
1. A brief description of the issue and steps to reproduce.
2. Whether the issue occurred in the Jira Issue Panel, `@ScopeRivet` Rovo Agent (`scrivet`), or `rovo:mcp`.
3. Any warning message shown in the panel (please redact any sensitive project or personal data before emailing).

---

## 2. Administrator & Security Quick Facts

- **100% Free:** No license purchase, no seat limits, no paywall, and no `app.licensing` setup required.
- **Runs on Atlassian & Zero External Egress:** ScopeRivet runs 100% inside Atlassian Forge using a deterministic local rule engine plus native Atlassian `rovo:agent` and `rovo:mcp`. It makes **zero outbound network requests**—no external domains to allowlist, no external API keys to manage, and no external servers storing your data.
- **Data Storage:** Baseline snapshots and UTC monthly site counters are stored solely in your tenant-isolated Atlassian Forge Storage. See our [Privacy Policy](https://yenlin1988.github.io/scoperivet/PRIVACY) for details.

---

## 3. Common Troubleshooting

### Q1. "Could not reach linked Confluence page (check app permissions). Auditing from Jira fields only."
ScopeRivet automatically falls back to Jira-only auditing when a linked Confluence page is restricted or the app lacks Confluence read scope on that space. You can keep using the Jira-only audit immediately, or ask your Atlassian site admin to verify Confluence read permissions and click **Retry Confluence Check**.

### Q2. "Clipboard access is blocked in this browser view."
Some browsers or strict iframe policies restrict `navigator.clipboard.writeText`. ScopeRivet never fails silently—it automatically opens a selectable text `CodeBlock` containing your `≤ 1,500`-token MCP contract so you can copy it manually.

### Q3. "Could not update Jira Description (missing Edit Issues permission...)"
Applying `Given-When-Then` criteria requires Jira **Edit Issues** permission for the current user/project. If you lack edit permission, copy the drafted criteria directly from the panel or request Edit Issues access from your project administrator.

### Q4. Want to test ScopeRivet safely without modifying a real Jira ticket?
Click **Load Sample Unclear Ticket** in the Jira Issue Panel. This opens the built-in `DEMO-101` **Sample Preview (Read-Only)** mode so you can inspect the Before (`34/100`) → After (`92/100`) flow without touching your real Jira issue.

### Q5. How do I use Rovo Agent and `rovo:mcp`?
- In Atlassian Rovo, mention `@ScopeRivet` (tag: `scrivet`) to batch-audit sprint backlog items for spec readiness and scope drift.
- In the Jira Issue Panel, use **Copy MCP Prompt Snippet** to send the token-budgeted (`≤ 1,500 tokens`) spec contract to Cursor or Claude Code alongside the companion `skill.md`.

---

## 4. Security & Vulnerability Disclosure

We take security seriously. If you discover a potential security vulnerability in ScopeRivet:

1. Email **[novacraftlabs.tw@gmail.com](mailto:novacraftlabs.tw@gmail.com)** with the subject line `[Security] ScopeRivet - <Brief Summary>`.
2. Include reproduction steps and potential impact.
3. Please do not test against other customers' Atlassian tenants or publicly disclose the issue before we have had a reasonable opportunity to investigate and remediate it.

---

## 5. Legal & Documentation Links

- **Privacy Policy:** [https://yenlin1988.github.io/scoperivet/PRIVACY](https://yenlin1988.github.io/scoperivet/PRIVACY)
- **Terms of Use (EULA):** [https://yenlin1988.github.io/scoperivet/TERMS](https://yenlin1988.github.io/scoperivet/TERMS)
- **Support & Security:** [https://yenlin1988.github.io/scoperivet/SUPPORT](https://yenlin1988.github.io/scoperivet/SUPPORT)
