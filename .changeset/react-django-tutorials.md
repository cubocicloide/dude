---
"@cubocicloide/stack-react-django": minor
---

Narrated tutorial videos (#197). Scaffolded projects ship a `create-tutorial` skill and a
`Project tour` example: tutorials are `@tutorial` Cucumber scenarios with narration steps
(`the narrator says "…"`, `the narrator points at "<selector>" and says "…"`) that run as
ordinary e2e tests. `pnpm --dir e2e tutorials` records them and builds
`docs/docs/tutorials/<id>.mp4` + `.vtt` with an ElevenLabs voice-over (cached per line;
caption-only without `ELEVENLABS_API_KEY` or with `--no-voice`). Needs `ffmpeg` on the host.
