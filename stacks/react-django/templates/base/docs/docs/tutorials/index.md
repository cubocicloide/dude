# Tutorials

No tutorial videos built yet. With the app running (`dude up`), run:

```bash
pnpm --dir e2e tutorials
```

It records every `@tutorial` scenario in `e2e/features/` and replaces this page with the
narrated videos. Set `ELEVENLABS_API_KEY` in `.env` for a voice-over; without it the videos
are caption-only. Ask your coding agent for the `create-tutorial` skill to add one.
