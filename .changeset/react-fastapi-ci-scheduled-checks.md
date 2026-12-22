---
'@cubocicloide/stack-react-fastapi': minor
---

`--ci github|gitlab|bitbucket` adds the scheduled checks next to the pull-request pipeline (#206): dependency updates (Dependabot on GitHub; Renovate on GitLab and Bitbucket, as a scheduled job) and a scheduled `dude security scan` on the code, the dependencies and the production images, its reports kept as artifacts. `docs/docs/ci.md`, a new page of the docs site, describes each provider's one-time setup: the token and its permissions, the schedules, how to run them by hand.

The scan runs `security/scan-all.sh`, now in every project: one scan on the code and the dependencies, then one per image a `<service>/Dockerfile.prod` builds. `dude security scan` adapts to restricted CI runners: `DUDE_SECURITY_CACHE_DIR` keeps the scanners' caches in a directory instead of Docker volumes, and `TRIVY_TARGET_IMAGE` accepts a `docker save` archive (a path ending in `.tar`), read without mounting the Docker socket.

`dude security scan --only`, `accept --only` and `verify --only` no longer count the baseline entries of the scanners left out as resolved: `accept --only` used to prune them.
