---
'@cubocicloide/stack-react-fastapi': patch
---

Python 3.15 in scaffolded projects (#233): the backend Dockerfiles (development and production) and the pull-request pipelines `--ci` generates now use Python 3.15, and the README says so. The GitLab and Bitbucket pipelines move to the `ghcr.io/astral-sh/uv:python3.15-trixie-slim` image, since uv publishes no bookworm image for 3.15. `requires-python` stays `>=3.13`.
