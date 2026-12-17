---
'@cubocicloide/stack-react-django': minor
---

Django 6 and a `django.tasks` option for background work (#144).

- The scaffold now runs on Django 6 (`django>=6.0,<6.2`, DRF 3.18), with every Django-coupled dependency range capped.
- `dude init` asks one question, `--tasks none|django|celery|celery-beat`, instead of the `celery`/`celeryBeat` booleans. `--celery` and `--celerybeat` keep working as hidden aliases, and existing `dude.json` files resolve as before. An unknown `--tasks` value now fails instead of scaffolding silently.
- `--tasks django` ships `django.tasks` on the `django-tasks-db` database queue: a `task_worker` compose service (`manage.py db_worker`), an example task with tests, and no Redis or Flower. With `--iac aws-ecs` it provisions the worker service without ElastiCache, plus a nightly EventBridge Scheduler task running `prune_db_task_results` (django.tasks has no scheduler of its own).
- `dude iac logs` / `dude iac status` only accept the services the project actually has.
- With `@cubocicloide/dude` older than the release adding hidden variables, `dude init` still asks the two legacy Celery questions as well; the answers resolve the same way.
