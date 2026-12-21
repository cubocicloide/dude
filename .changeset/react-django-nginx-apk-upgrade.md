---
'@cubocicloide/stack-react-django': patch
---

The frontend production image (`--iac aws-ecs`) runs `apk upgrade` on top of `nginx:1.31-alpine`, so it ships the Alpine package fixes released after upstream last rebuilt the image (busybox, zlib), as react-fastapi's does.
