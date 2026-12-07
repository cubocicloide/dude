---
'@cubocicloide/stack-react-django': patch
'@cubocicloide/stack-react-fastapi': patch
'@cubocicloide/stack-fastmcp': patch
---

`dude security scan` fixes (#167):

- bandit skips `.venv`, `node_modules` and every `tests/` package. It used to exclude only a `tests` folder the stacks do not create, and scanned an in-tree virtualenv (hundreds of third-party findings locally, none in CI).
- trivy-image runs from the project root, so it reads the project's `.trivyignore`; on react-fastapi it also passes `security/.trivyignore.yaml`, as trivy-fs does.
- trivy-image scans by default the image `dude up --build` builds (`<project>-backend` on the React stacks, which used to look for a `<project>-web` image no stack builds).
- A scanner that writes no report, or an unreadable one, or an unknown name in `--only`, fails the scan with exit 2, and `accept` does not rewrite the baseline without it. It used to be a warning, and the scan could pass with a scanner missing. When trivy-image finds no image, the error says how to build it or name another.
