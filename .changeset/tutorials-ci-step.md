---
'@cubocicloide/stack-react-fastapi': patch
'@cubocicloide/stack-react-django': patch
---

`--ci github|gitlab|bitbucket` adds an opt-in job that builds the tutorial videos as an artifact. It starts the app with Docker Compose, installs Chromium for Playwright and `ffmpeg`, runs `dude tutorials` and keeps the `.mp4` and `.vtt` files. It is off by default:

- **GitHub:** `.github/workflows/tutorials.yml`, run by hand only (`workflow_dispatch`).
- **GitLab:** a `tutorials` job, run only by a pipeline with `SCHEDULED_JOB=tutorials`, on a Docker-in-Docker service.
- **Bitbucket:** a `custom: tutorials` pipeline, a 2x step with a 6 GB Docker service.

An `ELEVENLABS_API_KEY` secret or variable adds the voice-over; without it the videos are caption-only. Since `.env` is not committed, the project's voice (`ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`) is set as a CI variable too; the GitHub workflow passes it from repository variables. Voice clips are cached between runs. `docs/docs/ci.md` documents each provider's setup.
