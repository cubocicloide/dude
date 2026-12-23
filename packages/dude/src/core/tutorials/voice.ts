/**
 * The voice-over half of `dude tutorials`: each narration line spoken once by
 * ElevenLabs and cached, so re-runs only pay for lines that changed.
 */
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import path from 'pathe'

/** Voice clips and their measured lengths — gitignored, kept across runs to save TTS cost. */
export const VOICE_CACHE_DIR = '.dude/cache/tutorials'

export interface VoiceConfig {
  apiKey?: string
  voiceId: string
  model: string
}

const DEFAULT_VOICE_ID = '21m00Tcm4TlvDq8ikWAM'
const DEFAULT_MODEL = 'eleven_multilingual_v2'

/**
 * `ELEVENLABS_*` from the environment, else from the project's `.env`. Only
 * those three keys are read from the file: nothing else in it reaches this
 * process.
 */
export function readVoiceConfig(projectRoot: string, env: NodeJS.ProcessEnv = process.env): VoiceConfig {
  let file: Record<string, string> = {}
  const dotenv = path.join(projectRoot, '.env')
  if (existsSync(dotenv)) {
    try {
      file = parseEnv(readFileSync(dotenv, 'utf8')) as Record<string, string>
    } catch {
      file = {}
    }
  }
  const pick = (k: string) => (env[k] || file[k] || '').trim() || undefined
  return {
    apiKey: pick('ELEVENLABS_API_KEY'),
    voiceId: pick('ELEVENLABS_VOICE_ID') ?? DEFAULT_VOICE_ID,
    model: pick('ELEVENLABS_MODEL') ?? DEFAULT_MODEL,
  }
}

/** Cache id of a line's clip — changes with the text, the voice or the model. */
export function clipId(text: string, voice: Pick<VoiceConfig, 'voiceId' | 'model'>): string {
  return createHash('sha1').update(`${voice.voiceId}\n${voice.model}\n${text}`).digest('hex').slice(0, 16)
}

export interface SpeakDeps {
  fetch: typeof fetch
  /** Length of an audio file in ms (ffprobe). */
  probeMs: (file: string) => number
  log: (line: string) => void
}

/**
 * Make sure every line has a cached clip. Returns, per line text, its clip file
 * and length in ms. Throws on an ElevenLabs error, with its status and body
 * (never the key).
 */
export async function speakLines(
  lines: string[],
  voice: VoiceConfig & { apiKey: string },
  cacheDir: string,
  deps: SpeakDeps,
): Promise<Map<string, { file: string; ms: number }>> {
  mkdirSync(cacheDir, { recursive: true })
  const manifestPath = path.join(cacheDir, 'durations.json')
  let durations: Record<string, number> = {}
  try {
    durations = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, number>
  } catch {
    durations = {}
  }

  const out = new Map<string, { file: string; ms: number }>()
  for (const text of new Set(lines)) {
    const id = clipId(text, voice)
    const file = path.join(cacheDir, `${id}.mp3`)
    if (!existsSync(file)) {
      deps.log(`voice: ${text.length > 60 ? `${text.slice(0, 60)}…` : text}`)
      const res = await deps.fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice.voiceId)}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: { 'xi-api-key': voice.apiKey, 'content-type': 'application/json' },
          body: JSON.stringify({ text, model_id: voice.model }),
        },
      )
      if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 300)}`)
      writeFileSync(file, Buffer.from(await res.arrayBuffer()))
      delete durations[id]
    }
    durations[id] ??= deps.probeMs(file)
    out.set(text, { file, ms: durations[id]! })
  }
  writeFileSync(manifestPath, `${JSON.stringify(durations, null, 2)}\n`)
  return out
}

/**
 * Voice every tutorial with its own voice (`@voice:<id>`) or the project's.
 * Returns, per voice id, the clips of the lines spoken in it — a line said in
 * two voices is two clips.
 */
export async function speakTutorials(
  tutorials: { lines: string[]; voice?: string }[],
  voice: VoiceConfig & { apiKey: string },
  cacheDir: string,
  deps: SpeakDeps,
): Promise<Map<string, Map<string, { file: string; ms: number }>>> {
  const linesByVoice = new Map<string, string[]>()
  for (const t of tutorials) {
    const id = t.voice ?? voice.voiceId
    linesByVoice.set(id, [...(linesByVoice.get(id) ?? []), ...t.lines])
  }
  const out = new Map<string, Map<string, { file: string; ms: number }>>()
  for (const [voiceId, lines] of linesByVoice) {
    out.set(voiceId, await speakLines(lines, { ...voice, voiceId }, cacheDir, deps))
  }
  return out
}

/**
 * How long the recorder holds each line: its clip's length, the longest one
 * when the line is said in more than one voice.
 */
export function holdDurations(
  clipsByVoice: Map<string, Map<string, { ms: number }>>,
): Record<string, number> {
  const holds: Record<string, number> = {}
  for (const clips of clipsByVoice.values()) {
    for (const [text, { ms }] of clips) holds[text] = Math.max(holds[text] ?? 0, ms)
  }
  return holds
}
