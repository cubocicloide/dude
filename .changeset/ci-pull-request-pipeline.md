---
'@cubocicloide/stack-react-django': minor
'@cubocicloide/stack-react-fastapi': minor
---

New `ci` init question (`--ci none|github|gitlab|bitbucket`, default `none`):
`dude init` scaffolds a pull-request pipeline for the chosen host
(`.github/workflows/pull-request.yml`, `.gitlab-ci.yml` or
`bitbucket-pipelines.yml`) running the local verify loop: `dude review`, then
the backend checks (ruff, migrations in step with the models, the OpenAPI schema
in step with `frontend/src/openapi`, mypy on react-fastapi) and pytest, with
PostgreSQL and Redis service containers only when selected.

A fresh scaffold now passes those checks: `ruff check` and `ruff format` are
clean, react-fastapi passes `mypy` and `alembic check` (its initial migration is
timezone-aware, as sqlmodel ≥ 0.0.45 models are, now the minimum), and the
bundled `openapi.yaml` is the one the backend actually generates.
