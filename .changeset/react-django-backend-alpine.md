---
'@cubocicloide/stack-react-django': patch
---

The backend production image (`--iac aws-ecs`) is built in two stages and runs on `python:3.14-alpine` (#214): uv builds the virtualenv and collects the static assets in the first stage, and the image that ships holds only Python, the virtualenv, the code and the static assets — no uv, no pip. It drops the HIGH vulnerabilities Debian has not fixed in `python:3.14-slim`, and the one in the `uv` binary. It also fixes three faults of the previous image:

- the Django admin answered 500: `collectstatic` ran with the local settings, so the manifest the production static storage needs was never written;
- `/api/docs/` answered 500: `templates/` (the API reference page) was not copied into the image;
- Celery beat could not start: it writes its schedule file to `/app`, which the unprivileged user could not write.
