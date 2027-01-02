---
'@cubocicloide/stack-airflow': minor
'@cubocicloide/stack-fastmcp': minor
'@cubocicloide/stack-react-django': minor
'@cubocicloide/stack-react-fastapi': minor
'@cubocicloide/stack-react-native-firebase': minor
'@cubocicloide/stack-tauri': minor
---

The scaffolded skills and agents about issues, pull requests and security work on the
host and tracker the project has: GitHub, GitLab or Bitbucket, with the issues there or
in Jira, and on the repository's default branch instead of `develop`. What differs in a
project is written in one place, "Issues and pull requests" in its `CLAUDE.md`.
`create-jira-issue` is now `create-issue`.

`security-scan` reads the new findings from `findings.new.json`, and updates the baseline
on the branch of the fixes, once they are gone from the scan, with the reason for each
accepted finding in its `notes`; before, findings being fixed were accepted too.
`verify-security-fixes` also runs on the branch of a fix, and no longer pushes to the base
branch.
