---
'@cubocicloide/stack-react-django': patch
---

Celery Beat's scheduled tasks now run: the worker also autodiscovers each app's
`tasks_scheduled.py`, where it rejected `apps.core.tasks_scheduled.heartbeat` as
an unregistered task every minute. A test in the generated project checks, in a
fresh interpreter, that every task in the beat schedule is registered.
