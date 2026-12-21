---
'@cubocicloide/stack-react-fastapi': patch
---

Newer base images in scaffolded projects (#209), as react-django got in #210:

- Frontend production image (`aws-eks`, `azure-aks`, `azure-aca`) on `nginxinc/nginx-unprivileged:1.31-alpine` (was 1.27), and its Alpine packages upgraded at build time (`apk upgrade`): upstream rebuilds that image less often than Alpine ships fixes, and the tag alone still carried CRITICAL and HIGH vulnerabilities. The image still runs as the unprivileged `nginx` user.
- Node 26 (the current LTS) in the frontend Dockerfiles and in the pull-request pipelines `--ci` generates; Python 3.14 in the backend Dockerfiles and pipelines (`requires-python` stays `>=3.13`); Flower 2.2 in docker-compose and the Helm charts.
- The pipelines install pnpm 10 with `npm install -g pnpm@10`: Node 25 and later ship without corepack.
