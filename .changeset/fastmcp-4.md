---
'@cubocicloide/stack-fastmcp': minor
---

Scaffolded servers move to FastMCP 4 (#243):

- `pyproject.toml` requires `fastmcp>=4.2,<5` (was `>=3.4,<4`). The scaffold uses none of the APIs FastMCP 4 removed, and its tests pass unchanged.
- The `create_note` example reports its status with `ctx.report_progress` instead of `ctx.info`: MCP log messages are deprecated as of protocol 2026-07-28 (SEP-2577), and FastMCP 4 warns on every call. A new test checks that the client receives the progress message. The MCP009 and MCP015 rules and the `create-tool` and `create-feature` skills now say the same, and no longer mention sampling, which FastMCP 4 removed.
- MCP008 also forbids `httpx2`, the HTTP client FastMCP 4 brings in, in component modules.
- MCP013's prose says what FastMCP 4 does with a duplicate name: the feature mounted first wins, and the server only logs a warning.

Existing projects keep their pin: `dude upgrade` does not rewrite files. To move one, change the `fastmcp` requirement in `fastmcp/pyproject.toml`, run `uv lock --upgrade-package fastmcp`, and follow FastMCP's upgrade guide (https://gofastmcp.com/docs/getting-started/upgrading/from-fastmcp-3).
