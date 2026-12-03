---
"@cubocicloide/dude": patch
---

Raise the minimum versions of runtime dependencies to releases that fix
published security advisories: `@modelcontextprotocol/sdk` ^1.32.0
(GHSA-46jr-4wx8-v453, GHSA-rvq5-wwqv-78pq, GHSA-f897-62hf-6gxq — `dude mcp`
only uses the stdio transport, so the HTTP-transport issues were not reachable,
but scanners flagged them in every project), `zod` ^4.6.6 (GHSA-mrhx-c7xc-m3w5),
and `handlebars` ^4.7.10. Projects pick the fixed versions up on their next
`pnpm install` after upgrading the CLI pin.
