---
'@cubocicloide/stack-react-fastapi': patch
'@cubocicloide/stack-react-django': patch
---

Generated projects ship two more tutorials next to the *Project tour*. Each one runs in `dude test --e2e` and builds with `dude tutorials`.

- *Users, end to end* follows the Users page down to the database: the page and its typed client, the backend view or router behind it, the detail page and both endpoints in the API reference. It creates its demo user (`ada@example.com`) in the backend container, so it needs the stack started with `dude up`. On react-fastapi it ships with `--database postgres`, which brings the Users page.
- *Adding a feature* walks the endpoint → typed client → page → e2e scenario → tutorial workflow, with the skill and the `dude` command for each step.

The steps opening a menu entry, the API reference and the home page now live in `e2e/steps/common.steps.ts`, where every feature can use them.
