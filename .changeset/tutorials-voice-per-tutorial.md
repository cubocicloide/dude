---
'@cubocicloide/dude': minor
'@cubocicloide/stack-react-fastapi': patch
'@cubocicloide/stack-react-django': patch
---

`dude tutorials`: a `@voice:<ElevenLabs voice id>` tag on a tutorial's scenario (or its feature) gives that tutorial its own voice; the others keep the project's `ELEVENLABS_VOICE_ID`. Two `@tutorial` scenarios whose names make the same video id — or a name with no letter or digit — now stop the command before it records, instead of one video silently replacing the other. The react-fastapi and react-django docs (`docs/docs/dude.md`) explain ids, voices and that the scaffolded tutorials belong to the project; the `create-tutorial` skill and `.env` mention the tag.
