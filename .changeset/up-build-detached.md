---
'@cubocicloide/stack-react-fastapi': patch
'@cubocicloide/stack-react-django': patch
'@cubocicloide/stack-fastmcp': patch
'@cubocicloide/stack-airflow': patch
---

`dude up --build` now starts the services in the background, like `dude up` and as its description always said (`docker compose up --build -d`). Before, it stayed attached to every container's logs, and Ctrl-C stopped the stack. Follow the logs with `dude logs`, as the command's description now says.
