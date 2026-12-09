---
'@cubocicloide/dude': patch
---

The interactive prompts of `dude init` now run on `@clack/prompts` 1.9 (was
0.7). The questions, their defaults and validation, Ctrl-C to abort, and the
non-empty-directory confirmation work as before; the prompts only look slightly
different (a block cursor, and a navigation hint under each choice list).
