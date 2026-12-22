---
'@cubocicloide/stack-fastmcp': patch
---

Newer and leaner images in scaffolded projects (#240):

- The production image (`--iac aws-ecs`) is built in two stages: uv builds the virtualenv on `ghcr.io/astral-sh/uv:python3.15-alpine`, and the image that ships runs on `python:3.15-alpine` with Alpine's packages upgraded, without uv or pip. The Debian-based image carried HIGH vulnerabilities with no fix, plus fixable ones in the base image's Python and in the uv binary.
- The development image moves to `python:3.15-slim`, and the MCP Inspector service to `node:26-alpine`. `requires-python` stays `>=3.13`.
