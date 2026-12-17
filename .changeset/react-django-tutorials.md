---
'@cubocicloide/dude': minor
'@cubocicloide/stack-react-django': minor
'@cubocicloide/stack-react-fastapi': minor
---

Narrated tutorial videos (#197), on react-django and react-fastapi.

- New shared command `dude tutorials [name] [--no-voice]` (`defineTutorialsCommand()`): builds a narrated video of every `@tutorial` e2e scenario against the running app — ElevenLabs voice-over cached per line in `.dude/cache/tutorials/` (caption-only without `ELEVENLABS_API_KEY` or with `--no-voice`), recording, ffmpeg mux → `docs/docs/tutorials/<id>.mp4` + `.vtt`. Needs `ffmpeg` on the host. `dude docs` regenerates the Tutorials page from the videos on disk.
- Scaffolded projects ship the recorder (`e2e/support/tutorial.ts`) and its narration steps (`the narrator says "…"`, `the narrator points at "<selector>" and says "…"`), a `Project tour` example that also runs in `dude test --e2e`, and a `create-tutorial` skill (routed by `/create`).
- Videos and the Tutorials page are built per machine and gitignored (`docs/docs/tutorials/.gitignore`), so a clone never shows players for videos it does not have.
- E2E recordings are now 1280×720.
