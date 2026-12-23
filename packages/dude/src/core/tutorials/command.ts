/**
 * Shared `tutorials` command — narrated videos built from the `@tutorial` e2e
 * scenarios.
 *
 *   // stacks/<stack>/src/index.ts
 *   import { defineTutorialsCommand } from '@cubocicloide/dude'
 *   commands: {
 *     tutorials: defineTutorialsCommand(),
 *   }
 *
 * The pipeline lives here, once, so a fix reaches every project through
 * `dude upgrade --cli` instead of staying frozen in each scaffold. What stays in
 * the project is only what runs inside its own Cucumber process — the narration
 * steps and the recorder in `e2e/support/tutorial.ts` — and the contract between
 * the two halves is three environment variables:
 *
 *   TUTORIAL=1                 recorder on: spotlight, caption, hold each line
 *   TUTORIAL_DURATIONS=<file>  JSON { line text → ms to hold } (voice clip lengths)
 *   TUTORIAL_TIMELINE_DIR=<d>  where the recorder writes one Timeline JSON per scenario
 *
 * Steps: voice the lines (ElevenLabs, cached; each tutorial in its `@voice:<id>`
 * or the project's voice) → record the scenarios against the
 * running app → mux each video with its clips (ffmpeg) → captions + docs page.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'pathe'
import type { StackCommandDef } from '../stack-contract.js'
import {
  TUTORIAL_TAG,
  exactNamePattern,
  findTutorialScenarios,
  selectScenarios,
  tutorialIdProblems,
} from './scenarios.js'
import {
  TUTORIALS_DOCS_DIR,
  muxArgs,
  recordBuiltTutorial,
  slug,
  toVtt,
  writeTutorialsPage,
  type Timeline,
} from './media.js'
import { VOICE_CACHE_DIR, holdDurations, readVoiceConfig, speakTutorials } from './voice.js'

export interface TutorialsCommandOptions {
  /** Command description shown by `dude help`. */
  description?: string
}

const isWindows = process.platform === 'win32'
// With `shell: true` (needed on Windows for pnpm's .cmd shim) arguments are
// joined into one command line, so anything with spaces must be quoted.
const quote = (a: string) => (isWindows && /[\s"^&|<>]/.test(a) ? `"${a.replace(/"/g, '""')}"` : a)

function exec(cmd: string, args: string[], cwd: string, env?: NodeJS.ProcessEnv): number | null {
  const r = spawnSync(cmd, args.map(quote), {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, ...env },
    shell: isWindows,
  })
  return r.error ? null : r.status
}

function hasTool(tool: string): boolean {
  return spawnSync(tool, ['-version'], { stdio: 'ignore', shell: isWindows }).status === 0
}

function probeMs(file: string): number {
  const r = spawnSync(
    'ffprobe',
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
    { encoding: 'utf8', shell: isWindows },
  )
  const secs = Number.parseFloat(r.stdout)
  if (r.status !== 0 || !Number.isFinite(secs)) throw new Error(`ffprobe could not read ${file}`)
  return Math.ceil(secs * 1000)
}

function fail(message: string): never {
  process.stderr.write(`\n  ✗  ${message}\n\n`)
  process.exit(1)
}

export function defineTutorialsCommand(options: TutorialsCommandOptions = {}): StackCommandDef {
  return {
    description:
      options.description ??
      'Build narrated tutorial videos from the @tutorial e2e scenarios (voice-over, captions) into docs/docs/tutorials/.',
    // Only projects whose stack ships the tutorials folder have the feature.
    available: (projectRoot) => existsSync(path.join(projectRoot, TUTORIALS_DOCS_DIR)),
    args: {
      name: {
        type: 'positional',
        description: 'Only the tutorials whose scenario name contains this text (default: all).',
        required: false,
      },
      'no-voice': {
        type: 'boolean',
        description: 'Caption-only videos: skip the ElevenLabs voice-over.',
      },
    },
    async run({ projectRoot, args }) {
      const e2eDir = path.join(projectRoot, 'e2e')
      const docsDir = path.join(projectRoot, TUTORIALS_DOCS_DIR)
      if (!existsSync(docsDir) || !existsSync(e2eDir)) {
        fail(`This project has no tutorials (no ${TUTORIALS_DOCS_DIR}/ or e2e/ folder).`)
      }

      const all = findTutorialScenarios(path.join(e2eDir, 'features'))
      const filter = typeof args.name === 'string' ? args.name : undefined
      const scenarios = selectScenarios(all, filter)
      if (!all.length) {
        fail(`No ${TUTORIAL_TAG} scenario in e2e/features/. Add one with the create-tutorial skill.`)
      }
      if (!scenarios.length) {
        fail(`No tutorial matches "${filter}". Available: ${all.map((s) => s.name).join(', ')}.`)
      }
      const idProblems = tutorialIdProblems(all)
      if (idProblems.length) fail(idProblems.join('\n     '))

      for (const tool of ['ffmpeg', 'ffprobe']) {
        if (!hasTool(tool)) {
          fail(`${tool} not found on PATH — install ffmpeg (macOS: brew install ffmpeg; Debian/Ubuntu: apt install ffmpeg).`)
        }
      }

      // 1. Voice — only the lines of the tutorials being built.
      const voice = readVoiceConfig(projectRoot)
      const noVoice = Boolean(args['no-voice'])
      let clipsByVoice = new Map<string, Map<string, { file: string; ms: number }>>()
      if (noVoice || !voice.apiKey) {
        process.stdout.write(
          noVoice
            ? 'voice: --no-voice — caption-only videos\n'
            : 'voice: no ELEVENLABS_API_KEY (environment or .env) — caption-only videos\n',
        )
      } else {
        try {
          clipsByVoice = await speakTutorials(
            scenarios,
            { ...voice, apiKey: voice.apiKey },
            path.join(projectRoot, VOICE_CACHE_DIR),
            { fetch, probeMs, log: (l) => process.stdout.write(`${l}\n`) },
          )
        } catch (e) {
          fail((e as Error).message)
        }
      }

      // 2. Record — the scenarios run against the running app, with the recorder on.
      const reportsDir = path.join(e2eDir, 'reports')
      const timelineDir = path.join(reportsDir, 'tutorials')
      const holdsFile = path.join(reportsDir, 'tutorial-durations.json')
      rmSync(timelineDir, { recursive: true, force: true })
      mkdirSync(reportsDir, { recursive: true })
      writeFileSync(holdsFile, JSON.stringify(holdDurations(clipsByVoice)))

      if (!existsSync(path.join(e2eDir, 'node_modules'))) {
        process.stdout.write('e2e/node_modules not found — installing the e2e dependencies…\n')
        if (exec('pnpm', ['install'], e2eDir) !== 0) fail('pnpm install failed in e2e/.')
        if (exec('pnpm', ['exec', 'playwright', 'install', 'chromium'], e2eDir) !== 0) {
          fail('playwright install failed in e2e/.')
        }
      }

      const names = scenarios.flatMap((s) => ['--name', exactNamePattern(s.name)])
      const status = exec('pnpm', ['exec', 'cucumber-js', '--tags', TUTORIAL_TAG, ...names], e2eDir, {
        TUTORIAL: '1',
        TUTORIAL_DURATIONS: holdsFile,
        TUTORIAL_TIMELINE_DIR: timelineDir,
      })
      if (status !== 0) {
        fail('Recording failed. Is the app running (`dude up`)? The scenario must pass `dude test --e2e` first.')
      }
      const timelines = existsSync(timelineDir)
        ? readdirSync(timelineDir)
            .filter((f) => f.endsWith('.json'))
            .map((f) => JSON.parse(readFileSync(path.join(timelineDir, f), 'utf8')) as Timeline)
        : []
      if (!timelines.length) {
        fail('No narration was recorded: do the scenarios use the narrator steps?')
      }

      // 3. Mux, captions, docs page.
      for (const t of timelines) {
        const video = path.join(reportsDir, 'videos', t.video)
        if (!existsSync(video)) fail(`Recorded video not found: e2e/reports/videos/${t.video}`)
        const id = slug(t.name)
        const tutorialVoice = scenarios.find((s) => s.name === t.name)?.voice ?? voice.voiceId
        const clips = clipsByVoice.get(tutorialVoice) ?? new Map<string, { file: string; ms: number }>()
        const voiced = t.narration.flatMap((l) => {
          const clip = clips.get(l.text)
          return clip ? [{ file: clip.file, at: l.at }] : []
        })
        if (exec('ffmpeg', muxArgs(video, voiced, path.join(docsDir, `${id}.mp4`)), projectRoot) !== 0) {
          fail(`ffmpeg failed while building ${id}.mp4.`)
        }
        writeFileSync(path.join(docsDir, `${id}.vtt`), toVtt(t.narration))
        recordBuiltTutorial(projectRoot, id, t.name)
        process.stdout.write(
          `  ✓  ${TUTORIALS_DOCS_DIR}/${id}.mp4 — ${t.name}${voiced.length ? '' : ' (caption-only)'}\n`,
        )
      }
      writeTutorialsPage(projectRoot)
      process.stdout.write('\nWatch them with `dude docs` → Tutorials.\n')
    },
  }
}
