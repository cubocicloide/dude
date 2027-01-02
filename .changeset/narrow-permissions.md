---
'@cubocicloide/stack-airflow': minor
'@cubocicloide/stack-fastmcp': minor
'@cubocicloide/stack-react-django': minor
'@cubocicloide/stack-react-fastapi': minor
'@cubocicloide/stack-react-native-firebase': minor
'@cubocicloide/stack-tauri': minor
---

The scaffolded `.claude/settings.json` approves in advance only what the daily loop needs:
editing the project, the checks, local branches and commits, reading issues and pull
requests. Pushing, creating issues and pull requests, deleting, `docker`, interpreters and
package installs now ask first, and `.env` files and keys are refused. Before, `git *`,
`docker *`, `node *` and the like were allowed, which allowed anything. Skills no longer
carry permissions of their own (`allowed-tools`).

`dude upgrade` does not change files of an existing project: to take this up, copy
`.claude/settings.json` from a new scaffold of the same stack and remove the
`allowed-tools` line from the skills in `.claude/skills/`. Allow more for yourself in
`.claude/settings.local.json`; "What Claude may run without asking", in the docs, says how.
