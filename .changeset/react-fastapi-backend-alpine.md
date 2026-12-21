---
'@cubocicloide/stack-react-fastapi': patch
---

The backend production image (`--iac aws-eks`, `azure-aks`, `azure-aca`) is built in two stages and runs on `python:3.14-alpine` (#214): uv builds the virtualenv in the first stage, and the image that ships holds only Python, the virtualenv and the code — no uv, no pip. It drops the HIGH vulnerabilities Debian has not fixed in `python:3.14-slim`, and the one in the `uv` binary. The virtualenv's commands are on `PATH`, so the image, the Helm charts and the Container Apps jobs call `uvicorn`, `alembic` and `celery` directly instead of through `uv run`.
