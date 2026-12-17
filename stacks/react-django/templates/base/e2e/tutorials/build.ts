/**
 * Build narrated tutorial videos from the `@tutorial` scenarios.
 *
 *   pnpm tutorials                 # every @tutorial scenario
 *   pnpm tutorials "Project tour"  # scenarios whose name contains the text
 *   pnpm tutorials --no-voice      # caption-only videos, no ElevenLabs call
 *
 * 1. Voice: every narration line is spoken by ElevenLabs once and cached in tutorials/.cache/
 *    (keyed by text + voice + model), so unchanged lines are never paid for twice.
 *    No ELEVENLABS_API_KEY → caption-only videos.
 * 2. Record: cucumber-js runs the @tutorial scenarios with TUTORIAL=1 against the running app.
 * 3. Mux: ffmpeg lays each clip over the video at the moment it was spoken →
 *    ../docs/docs/tutorials/<id>.mp4 + <id>.vtt, and regenerates the docs page index.md.
 *
 * Needs ffmpeg/ffprobe on PATH and the app running (`dude up`). Reads ELEVENLABS_* from ../.env.
 */
import { spawnSync } from 'child_process'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'fs'
import path from 'path'
import {
  CACHE_DIR,
  TIMELINE_DIR,
  clipId,
  voice,
  type NarrationLine,
} from './shared'

const E2E = path.join(__dirname, '..')
const OUT_DIR = path.join(E2E, '..', 'docs', 'docs', 'tutorials')
const args = process.argv.slice(2)
const noVoice = args.includes('--no-voice')
const nameFilter = args.find((a) => !a.startsWith('--'))

function run(
  cmd: string,
  argv: string[],
  opts: { env?: NodeJS.ProcessEnv } = {}
) {
  const res = spawnSync(cmd, argv, {
    cwd: E2E,
    stdio: ['ignore', 'pipe', 'inherit'],
    env: opts.env,
    encoding: 'utf8',
  })
  if (res.error || res.status !== 0)
    throw new Error(`${cmd} ${argv.slice(0, 3).join(' ')}… failed`)
  return res.stdout
}

function requireTool(tool: string) {
  if (spawnSync(tool, ['-version'], { stdio: 'ignore' }).status !== 0) {
    throw new Error(
      `${tool} not found on PATH — install ffmpeg (e.g. brew install ffmpeg / apt install ffmpeg).`
    )
  }
}

/** Narration lines of every @tutorial feature (double-quoted `says "…"` only). */
function narrationLines(): string[] {
  const dir = path.join(E2E, 'features')
  const lines = new Set<string>()
  for (const file of readdirSync(dir, { recursive: true }) as string[]) {
    if (!file.endsWith('.feature')) continue
    const src = readFileSync(path.join(dir, file), 'utf8')
    if (!src.includes('@tutorial')) continue
    for (const m of src.matchAll(/says "((?:[^"\\]|\\.)*)"/g))
      lines.add(m[1].replace(/\\"/g, '"'))
  }
  return [...lines]
}

async function speak(lines: string[]) {
  const key = process.env.ELEVENLABS_API_KEY
  if (noVoice || !key) {
    console.log(
      noVoice
        ? 'voice: --no-voice — caption-only videos'
        : 'voice: no ELEVENLABS_API_KEY — caption-only videos'
    )
    return
  }
  mkdirSync(CACHE_DIR, { recursive: true })
  const manifestPath = path.join(CACHE_DIR, 'durations.json')
  const durations: Record<string, number> = existsSync(manifestPath)
    ? JSON.parse(readFileSync(manifestPath, 'utf8'))
    : {}
  for (const text of lines) {
    const id = clipId(text)
    const mp3 = path.join(CACHE_DIR, `${id}.mp3`)
    if (!existsSync(mp3)) {
      console.log(`voice: ${text.slice(0, 60)}…`)
      const res = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voice().id}?output_format=mp3_44100_128`,
        {
          method: 'POST',
          headers: { 'xi-api-key': key, 'content-type': 'application/json' },
          body: JSON.stringify({ text, model_id: voice().model }),
        }
      )
      if (!res.ok)
        throw new Error(`ElevenLabs ${res.status}: ${await res.text()}`)
      writeFileSync(mp3, Buffer.from(await res.arrayBuffer()))
    }
    if (!durations[id]) {
      const secs = run('ffprobe', [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        mp3,
      ])
      durations[id] = Math.ceil(parseFloat(secs) * 1000)
    }
  }
  writeFileSync(manifestPath, JSON.stringify(durations, null, 2))
}

const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const stamp = (ms: number) => new Date(ms).toISOString().slice(11, 23)

function vtt(lines: NarrationLine[]) {
  return (
    'WEBVTT\n\n' +
    lines
      .map((l) => `${stamp(l.at)} --> ${stamp(l.at + l.ms)}\n${l.text}\n`)
      .join('\n')
  )
}

function mux(timeline: {
  name: string
  video: string
  narration: NarrationLine[]
}) {
  const id = slug(timeline.name)
  const video = path.join(E2E, 'reports', 'videos', timeline.video)
  const voiced = noVoice
    ? []
    : timeline.narration.filter((l) =>
        existsSync(path.join(CACHE_DIR, `${l.clip}.mp3`))
      )
  const argv = ['-y', '-v', 'error', '-i', video]
  for (const l of voiced) argv.push('-i', path.join(CACHE_DIR, `${l.clip}.mp3`))
  if (voiced.length) {
    const delays = voiced.map(
      (l, i) => `[${i + 1}:a]adelay=${l.at}:all=1[a${i}]`
    )
    const inputs = voiced.map((_, i) => `[a${i}]`).join('')
    argv.push(
      '-filter_complex',
      `${delays.join(';')};${inputs}amix=inputs=${voiced.length}:normalize=0[aout]`
    )
    argv.push('-map', '0:v', '-map', '[aout]', '-c:a', 'aac')
  }
  argv.push(
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-preset',
    'veryfast',
    '-crf',
    '23',
    '-movflags',
    '+faststart'
  )
  argv.push(path.join(OUT_DIR, `${id}.mp4`))
  run('ffmpeg', argv)
  writeFileSync(path.join(OUT_DIR, `${id}.vtt`), vtt(timeline.narration))
  return { id, title: timeline.name }
}

/** Docs page listing every built tutorial (merges with earlier, filtered builds). */
function writeIndex(built: { id: string; title: string }[]) {
  const listPath = path.join(OUT_DIR, 'tutorials.json')
  const all: Record<string, string> = existsSync(listPath)
    ? JSON.parse(readFileSync(listPath, 'utf8'))
    : {}
  for (const t of built) all[t.id] = t.title
  for (const id of Object.keys(all))
    if (!existsSync(path.join(OUT_DIR, `${id}.mp4`))) delete all[id]
  writeFileSync(listPath, JSON.stringify(all, null, 2))
  const body = Object.entries(all)
    .map(
      ([id, title]) =>
        `## ${title}\n\n<video controls preload="metadata" width="100%" src="${id}.mp4">\n` +
        `  <track kind="captions" srclang="en" label="English" src="${id}.vtt">\n</video>\n`
    )
    .join('\n')
  writeFileSync(
    path.join(OUT_DIR, 'index.md'),
    `# Tutorials\n\nGenerated by \`pnpm --dir e2e tutorials\` from the \`@tutorial\` scenarios in \`e2e/features/\`.\n\n${body}`
  )
}

async function main() {
  const dotenv = path.join(E2E, '..', '.env')
  if (existsSync(dotenv)) process.loadEnvFile(dotenv)
  requireTool('ffmpeg')
  requireTool('ffprobe')
  await speak(narrationLines())

  rmSync(TIMELINE_DIR, { recursive: true, force: true })
  const cucumber = [
    'cucumber-js',
    '--tags',
    '@tutorial',
    ...(nameFilter ? ['--name', nameFilter] : []),
  ]
  const rec = spawnSync('npx', cucumber, {
    cwd: E2E,
    stdio: 'inherit',
    env: { ...process.env, TUTORIAL: '1' },
  })
  if (rec.status !== 0)
    throw new Error(
      'Recording failed — fix the failing scenario first (is the app running? `dude up`).'
    )
  if (!existsSync(TIMELINE_DIR))
    throw new Error('No @tutorial scenario with narration steps ran.')

  mkdirSync(OUT_DIR, { recursive: true })
  const built = readdirSync(TIMELINE_DIR).map((f) =>
    mux(JSON.parse(readFileSync(path.join(TIMELINE_DIR, f), 'utf8')))
  )
  writeIndex(built)
  for (const t of built)
    console.log(`✓ docs/docs/tutorials/${t.id}.mp4 — ${t.title}`)
}

main().catch((err: Error) => {
  console.error(`tutorials: ${err.message}`)
  process.exit(1)
})
