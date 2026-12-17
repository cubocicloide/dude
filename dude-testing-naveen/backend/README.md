# Backend

Django + Django REST Framework service for `dude-testing-naveen`.

## App structure

```
backend/
├── manage.py           # Django CLI entry point
├── config/             # project package
│   ├── settings/
│   │   ├── base.py     # shared settings (apps, DRF, storage, logging)
│   │   ├── local.py    # development — DEBUG, dev SECRET_KEY fallback
│   │   └── production.py  # deployed — everything from the environment
│   ├── urls.py         # root URLconf — mounts every app under api/
│   ├── wsgi.py         # gunicorn entry point
│   └── asgi.py
└── apps/               # one Django app per domain
    ├── core/           # health endpoint, shared plumbing
    ├── users/          # custom User model (AUTH_USER_MODEL) + read-only API
    └── <your-app>/     # models.py, serializers.py, services.py, views.py,
                        # urls.py, admin.py, migrations/, tests/
```

Conventions enforced by `dude lint` (see `.claude/rules/BE/` at the project
root): explicit serializer `fields`, explicit `permission_classes` on every
view, ORM **writes only in `services.py`**, every app has migrations and a
`tests/` package, models define `__str__` + `Meta.ordering`.

## Requirements

- Python 3.13+
- [uv](https://docs.astral.sh/uv/) (recommended)
- Docker (recommended for full-stack dev)

## Run with Docker

```bash
docker compose up --build
```

Migrations run automatically on container start via `start.sh`.

After changing a model:

```bash
dude db makemigration --message "describe change"
dude db migrate
```

Create an admin account for <http://localhost:8000/admin/>:

```bash
dude db superuser
```

The admin is themed by [django-unfold](https://unfoldadmin.com) (configured via
`UNFOLD` in `config/settings/base.py`). When you register a new model, subclass
**Unfold's** `ModelAdmin`, not Django's — Django's renders unstyled inside the
themed layout:

```python
from django.contrib import admin
from unfold.admin import ModelAdmin


@admin.register(MyModel)
class MyModelAdmin(ModelAdmin): ...
```

Background work uses Django's built-in tasks framework (`django.tasks`) with
the `django-tasks-db` database backend: `ping.enqueue()` writes a row, and the
`task_worker` service (`manage.py db_worker`, started by docker compose) runs
it. Follow it with `dude logs --service task_worker`. There is no scheduler: for
recurring work run a management command from cron/EventBridge, and prune old
results with `python manage.py prune_db_task_results`.

## Run locally (without Docker)

```bash
uv sync
uv run python manage.py migrate
uv run python manage.py runserver 0.0.0.0:8000
```

Then open <http://localhost:8000/api/health/> — the interactive API reference
lives at <http://localhost:8000/api/docs/> (Scalar, rendered from
`backend/templates/api-docs.html`) and the raw OpenAPI schema at
<http://localhost:8000/api/schema/>.

The reference's prose — authentication, conventions, the domain lifecycle — is
hand-written in `backend/config/api_docs.py`. Keep it current: the schema is
generated, that file is not.

## Tests

```bash
uv run pytest            # or `dude test --backend` from the project root
```
