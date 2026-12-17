/**
 * The video half of `dude tutorials`: captions, the ffmpeg mux, and the docs
 * page that lists the built videos. Pure functions where possible, so the
 * shapes ffmpeg and MkDocs receive are tested without either installed.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import path from 'pathe'

/** One narration line as the recorder logged it (e2e/support/tutorial.ts). */
export interface NarrationLine {
  /** ms from the start of the scenario's video. */
  at: number
  /** How long the line was held on screen. */
  ms: number
  text: string
}

/** What the recorder writes per scenario, in the timeline directory. */
export interface Timeline {
  name: string
  /** The scenario's video file name under e2e/reports/videos/. */
  video: string
  narration: NarrationLine[]
}

/** Where the built videos and their docs page live, relative to the project root. */
export const TUTORIALS_DOCS_DIR = 'docs/docs/tutorials'
/** Ids → titles of the videos built on this machine (gitignored with them). */
const LIST_FILE = 'tutorials.json'

export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const stamp = (ms: number) => new Date(Math.max(0, ms)).toISOString().slice(11, 23)

/** WebVTT captions: one cue per narration line, for as long as it was held. */
export function toVtt(lines: NarrationLine[]): string {
  return (
    'WEBVTT\n\n' +
    lines.map((l) => `${stamp(l.at)} --> ${stamp(l.at + l.ms)}\n${l.text}\n`).join('\n')
  )
}

/**
 * ffmpeg arguments laying each voice clip over the video at the moment its line
 * was spoken. No clips → a silent, caption-only video.
 */
export function muxArgs(video: string, clips: { file: string; at: number }[], out: string): string[] {
  const argv = ['-y', '-v', 'error', '-i', video]
  for (const c of clips) argv.push('-i', c.file)
  if (clips.length) {
    const delays = clips.map((c, i) => `[${i + 1}:a]adelay=${Math.round(c.at)}:all=1[a${i}]`)
    const inputs = clips.map((_, i) => `[a${i}]`).join('')
    argv.push(
      '-filter_complex',
      `${delays.join(';')};${inputs}amix=inputs=${clips.length}:normalize=0[aout]`,
      '-map',
      '0:v',
      '-map',
      '[aout]',
      '-c:a',
      'aac',
    )
  }
  argv.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '23')
  argv.push('-movflags', '+faststart', out)
  return argv
}

function readList(dir: string): Record<string, string> {
  try {
    return JSON.parse(readFileSync(path.join(dir, LIST_FILE), 'utf8')) as Record<string, string>
  } catch {
    return {}
  }
}

/** Record a built video's title, for the docs page. */
export function recordBuiltTutorial(projectRoot: string, id: string, title: string): void {
  const dir = path.join(projectRoot, TUTORIALS_DOCS_DIR)
  const list = readList(dir)
  list[id] = title
  writeFileSync(path.join(dir, LIST_FILE), `${JSON.stringify(list, null, 2)}\n`)
}

export function renderTutorialsPage(videos: { id: string; title: string }[]): string {
  const head = '# Tutorials\n\n'
  if (!videos.length) {
    return (
      head +
      'No tutorial videos on this machine yet. With the app running (`dude up`), build them with:\n\n' +
      '```bash\ndude tutorials\n```\n\n' +
      'It records every `@tutorial` scenario in `e2e/features/` as a narrated video. Set\n' +
      '`ELEVENLABS_API_KEY` in `.env` for a voice-over; without it the videos are caption-only.\n' +
      'Videos are built on each machine and never committed. To add a tutorial, ask your coding\n' +
      'agent for the `create-tutorial` skill.\n'
    )
  }
  const body = videos
    .map(
      ({ id, title }) =>
        `## ${title}\n\n<video controls preload="metadata" width="100%" src="${id}.mp4">\n` +
        `  <track kind="captions" srclang="en" label="English" src="${id}.vtt">\n</video>\n`,
    )
    .join('\n')
  return `${head}Built by \`dude tutorials\` from the \`@tutorial\` scenarios in \`e2e/features/\`.\n\n${body}`
}

/**
 * Write `docs/docs/tutorials/index.md` from the videos actually on disk.
 *
 * The page is generated — by `dude tutorials` and by `dude docs` before it
 * serves — and gitignored with the videos, so a page can never point at a video
 * this clone does not have. Returns false when the project has no tutorials
 * folder (a stack without the feature).
 */
export function writeTutorialsPage(projectRoot: string): boolean {
  const dir = path.join(projectRoot, TUTORIALS_DOCS_DIR)
  if (!existsSync(dir)) return false
  const list = readList(dir)
  const onDisk = new Set(readdirSync(dir).filter((f) => f.endsWith('.mp4')).map((f) => f.slice(0, -4)))
  const videos = [...onDisk]
    .sort()
    .map((id) => ({ id, title: list[id] ?? id }))
  const target = path.join(dir, 'index.md')
  const page = renderTutorialsPage(videos)
  if (!existsSync(target) || readFileSync(target, 'utf8') !== page) writeFileSync(target, page)
  return true
}
