---
'@cubocicloide/stack-react-fastapi': patch
'@cubocicloide/stack-react-django': patch
---

The home page's Quick links now have one "API reference" link, opened through the dev server's `/api` proxy, in place of "API docs (Swagger)" and "ReDoc". The backend serves neither Swagger UI nor ReDoc any more: `/api/docs` is the Scalar reference, and `/api/redoc` was a 404.
