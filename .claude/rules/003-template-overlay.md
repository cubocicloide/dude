---
paths:
  - "stacks/**/templates/**"
---

# Template overlay system

## Overlays

Files are copied in this order; later overlays win on conflict:

Overlays live under `stacks/<stack>/templates/`:

1. `templates/base/` — base files, always applied
2. `templates/postgres/` — applied when `--database postgres`
3. `templates/celery/` — applied when `--celery`
4. `templates/celerybeat/` — applied when `--celerybeat` (implies `--celery`)
   - react-django selects background work with one `--tasks none|django|celery|celery-beat`
     answer instead (`--celery`/`--celerybeat` stay as hidden aliases), and adds
     `templates/django-tasks/` — applied when `--tasks django`
5. `templates/ci-<provider>/` — react-fastapi, react-django, fastmcp and tauri, applied
   when `--ci github|gitlab|bitbucket`: the pull-request pipeline, the dependency
   update config, the security scan (pull requests and scheduled), on react-fastapi and react-django the
   opt-in tutorial videos job, and `docs/docs/ci.md`

## Handlebars context variables

Every `.hbs` file has access to:

| Variable         | Type    | Description                                                       |
| ---------------- | ------- | ----------------------------------------------------------------- |
| `projectName`    | string  | The name passed to `dude init`                                    |
| `withPostgres`   | boolean | `true` when `--database postgres`                                 |
| `withCelery`     | boolean | `true` when `--celery` or `--celerybeat`                          |
| `withCeleryBeat` | boolean | `true` when `--celerybeat`                                        |
| `withDjangoTasks`| boolean | `true` when `--tasks django` (react-django)                       |
| `withWorker`     | boolean | `true` when Celery or django.tasks is (react-django)              |
| `withRedis`      | boolean | `true` when Celery or CeleryBeat is enabled                       |
| `withServices`   | boolean | `true` when Postgres or Redis is (react-fastapi, react-django)    |
| `withCi`         | boolean | `true` when `--ci` names a provider (react-fastapi, react-django, fastmcp, tauri) |
| `ciFile`         | string  | The pipeline file `--ci` scaffolds, e.g. `.gitlab-ci.yml`         |

Use `{{#if withPostgres}}…{{/if}}` to guard conditional blocks.

## File naming

- Plain files are copied verbatim (e.g. `tsconfig.json`).
- Files ending in `.hbs` are processed with Handlebars; the `.hbs` suffix is
  stripped (e.g. `README.md.hbs` → `README.md`).
- Files named `_gitignore` are renamed to `.gitignore` during scaffolding.

## Adding a new file

- **Always present**: add to `templates/base/`.
- **Postgres-only**: add to `templates/postgres/`.
- **Celery-only**: add to `templates/celery/`.
- **CeleryBeat-only**: add to `templates/celerybeat/`.
- **Optional content within a file**: use `{{#if withPostgres}}…{{/if}}` inside
  an `.hbs` file in `templates/base/`.

## Testing changes

After modifying any template file, always verify with the dev scaffold loop:

```bash
make dev-init                               # base scaffold
make dev-init STACK_OPTS="--database postgres --celery --celerybeat"  # full scaffold
cd private/examples/test-local && dude lint
```
