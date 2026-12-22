---
'@cubocicloide/dude': minor
---

The frappe stack is no longer maintained: `dude init` no longer offers it, and `--stack frappe` now fails as an unknown stack (#235). Projects already scaffolded with it keep working, since their stack is pinned in `package.json`; `--stack @cubocicloide/stack-frappe` still loads the last published version.
