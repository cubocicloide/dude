---
'@cubocicloide/stack-react-django': patch
---

Newer base images in scaffolded projects (#208):

- Frontend production image on `nginx:1.31-alpine` (was 1.27, whose Alpine packages carried known CRITICAL and HIGH vulnerabilities in OpenSSL, curl, musl and others).
- Node 26 (the current LTS) in the frontend Dockerfiles and in the pull-request pipelines `--ci` generates; Python 3.14 in the backend Dockerfiles and pipelines (`requires-python` stays `>=3.13`); Flower 2.2.
- The pipelines install pnpm 10 with `npm install -g pnpm@10`: Node 25 and later ship without corepack.
