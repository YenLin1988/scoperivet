# ScopeRivet — Spec & Rovo MCP

**Turn vague Jira tickets into Given-When-Then specs & IDE MCP contracts in 15s. 100% Free, Runs on Atlassian.**

- **Architecture:** 100% Free · Runs on Atlassian (Forge `nodejs22.x` arm64) · Deterministic Local Rules · Native Rovo (`app.rovo.tag: scrivet`) · Zero External Egress
- **IDE Skill:** [`skill.md`](./skill.md) (`rovo:mcp`, `<= 1,500 tokens` contract budget)
- **Legal & Support:** [Privacy Policy](https://yenlin1988.github.io/scoperivet/PRIVACY) · [Terms of Use](https://yenlin1988.github.io/scoperivet/TERMS) · [Support](https://yenlin1988.github.io/scoperivet/SUPPORT)
- **Maintainer:** Yen-Che Lin (`novacraftlabs.tw@gmail.com`)

## Verification

```bash
npm install
npm run typecheck
npm test
npm run audit:zero-egress
```
