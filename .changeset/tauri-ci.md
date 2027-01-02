---
'@cubocicloide/stack-tauri': minor
---

`dude init --ci github|gitlab|bitbucket` scaffolds CI for the project: a pull-request
pipeline (`dude review`, `dude test`, the frontend's tests if there are any, and a build
of the app, on Linux), dependency updates (Dependabot on GitHub, Renovate on GitLab and
Bitbucket; the dude pins are left to `dude upgrade`), a scheduled `dude security scan`
that keeps its reports, and `docs/docs/ci.md` with each provider's setup. The default,
`none`, scaffolds what it did before.
