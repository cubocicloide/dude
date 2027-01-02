---
'@cubocicloide/stack-tauri': minor
---

`dude init --mobile no` scaffolds a desktop-only project: no `release-mobile` skill, no
mobile page in the docs, nothing about Android and iOS in `CLAUDE.md`, the README and the
Home page beyond how to add them. The default, `yes`, scaffolds what it did before.

In such a project `dude android init` and `dude ios init` add the platform and those files;
until then `dude help` and `dude cheatsheet` leave out the other mobile commands, `dude
doctor` checks the mobile tools only with `--mobile`, and `dude icon` keeps only the desktop
icons.
