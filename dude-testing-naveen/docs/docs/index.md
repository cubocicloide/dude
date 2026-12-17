# Welcome

This is the documentation for **dude-testing-naveen** — a full-stack web application built with React + Django REST Framework, scaffolded with [`dude`](https://github.com/cubocicloide/dude).

---

## Getting started

`dude` is the project CLI, published on the public npm registry. Install the
global launcher, then provision and start the app.

```bash
# 1. Install the dude launcher globally (the only global install).
npm install -g @cubocicloide/dude-launcher

# 2. Scaffold the project (how dude-testing-naveen was created). Already inside it
#    or cloned it? Skip this and go straight to `pnpm install`.
dude init dude-testing-naveen
cd dude-testing-naveen

# 3. Provision the project's pinned toolchain (CLI + stack) from the lockfile.
pnpm install

# 4. Build the images and start every service (first run).
#    Django migrations are applied automatically on boot.
dude up
```

From then on, `dude up` starts everything and `dude down` stops it. See
[Working with dude](dude.md) for the full command reference and
[the README](https://github.com/cubocicloide/dude) for prerequisites.

To serve this documentation site:

```bash
dude docs          # → http://localhost:8001
```

---

## Contents

- [Working with dude](dude.md) — CLI reference: start the stack, run tests, scan for security issues, and more.
- [Command reference](api.md) — auto-generated list of every command available in this project.
- [Writing docs](mkdocs.md) — How to add pages to this documentation site and the Markdown syntax supported.

---

## Quick links

| Resource | URL |
|----------|-----|
| Frontend (dev) | <http://localhost:5173> |
| Backend API | <http://localhost:8000> |
| API reference (Scalar) | <http://localhost:8000/api/docs/> |
| OpenAPI schema | <http://localhost:8000/api/schema/> |
| API health | <http://localhost:8000/api/health/> |
| Django admin (Unfold theme) | <http://localhost:8000/admin/> |
| This docs site | <http://localhost:8001> |

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 19, Vite, TypeScript (strict), Ant Design, TanStack Query |
| Backend | Django 6, Django REST Framework, drf-spectacular, Python ≥ 3.13, uv |
| Database | SQLite (dev default — Django migrations) |
| Async jobs | django.tasks (database queue via django-tasks-db) |
| Infra | Docker Compose, Dockerfiles for frontend and backend |
| Testing | pytest + pytest-django · Playwright + Cucumber |
| Security | Bandit · Semgrep · Trivy |
| Docs | MkDocs Material |
