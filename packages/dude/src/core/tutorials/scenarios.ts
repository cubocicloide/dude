/**
 * Reading the `@tutorial` scenarios out of a project's Cucumber features.
 *
 * A tutorial is an ordinary e2e scenario tagged `@tutorial` (on the scenario or
 * on its feature) whose narration steps say what the video says:
 *
 *   * the narrator says "…"
 *   * the narrator points at "<selector>" and says "…"
 *
 * `dude tutorials` needs those lines before it records, to voice them and to
 * tell the recorder how long to hold each one. This is a line-oriented reader
 * for exactly that, not a Gherkin parser: tags, `Feature:`, `Background:`,
 * `Scenario:` (and `Scenario Outline:` / `Example:`) and narration steps.
 *
 * A `@voice:<ElevenLabs voice id>` tag on the scenario (or on its feature) gives
 * that tutorial its own voice; without one it speaks with the project's
 * (`ELEVENLABS_VOICE_ID`). A scenario's tag wins over its feature's.
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'pathe'
import { slug } from './media.js'

export const TUTORIAL_TAG = '@tutorial'
/** `@voice:<id>` — the tutorial's own voice. */
export const VOICE_TAG = '@voice:'

export interface TutorialScenario {
  /** The scenario's name — also the video's title. */
  name: string
  /** Feature file, relative to the features directory. */
  file: string
  /** Narration lines in order, unescaped exactly as Cucumber passes them to the step. */
  lines: string[]
  /** Its own voice id, from a `@voice:<id>` tag; absent → the project's voice. */
  voice?: string
}

/** The last `@voice:<id>` among the tags, so a scenario's wins over its feature's. */
function voiceOf(tags: string[]): string | undefined {
  const tag = tags.filter((t) => t.startsWith(VOICE_TAG) && t.length > VOICE_TAG.length).pop()
  return tag?.slice(VOICE_TAG.length)
}

/** `says "…"` with Cucumber's `{string}` escaping (`\"` inside the quotes). */
const NARRATION = /\bthe narrator (?:points at "(?:[^"\\]|\\.)*" and )?says "((?:[^"\\]|\\.)*)"/

const unescape = (s: string) => s.replace(/\\(["\\])/g, '$1')

/** Parse one feature file's source into its `@tutorial` scenarios. */
export function parseTutorialFeature(source: string, file: string): TutorialScenario[] {
  const scenarios: TutorialScenario[] = []
  let pendingTags: string[] = []
  let featureTags: string[] = []
  let background: string[] = []
  let current: (TutorialScenario & { tagged: boolean }) | null = null
  let inBackground = false

  const close = () => {
    if (current?.tagged) {
      const { name, voice, lines } = current
      scenarios.push({ name, file, lines: [...background, ...lines], ...(voice ? { voice } : {}) })
    }
    current = null
  }

  for (const raw of source.split(/\r?\n/)) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue

    if (line.startsWith('@')) {
      pendingTags.push(...line.split(/\s+/).filter((t) => t.startsWith('@')))
      continue
    }

    const keyword = /^(Feature|Rule|Background|Scenario Outline|Scenario Template|Scenario|Example):\s*(.*)$/.exec(line)
    if (keyword) {
      const [, kind, title] = keyword
      close()
      inBackground = false
      if (kind === 'Feature') {
        featureTags = pendingTags
        background = []
      } else if (kind === 'Background') {
        inBackground = true
        background = []
      } else if (kind !== 'Rule') {
        const tags = [...featureTags, ...pendingTags]
        current = {
          name: title!.trim(),
          file,
          lines: [],
          voice: voiceOf(tags),
          tagged: tags.includes(TUTORIAL_TAG),
        }
      }
      pendingTags = []
      continue
    }

    const narration = NARRATION.exec(line)
    if (!narration) continue
    const text = unescape(narration[1]!)
    if (inBackground) background.push(text)
    else current?.lines.push(text)
  }
  close()
  return scenarios
}

/** Every `@tutorial` scenario under `featuresDir` (recursively), in file order. */
export function findTutorialScenarios(featuresDir: string): TutorialScenario[] {
  let files: string[]
  try {
    files = (readdirSync(featuresDir, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.feature'))
      .sort()
  } catch {
    return []
  }
  return files.flatMap((f) =>
    parseTutorialFeature(readFileSync(path.join(featuresDir, f), 'utf8'), f),
  )
}

/**
 * What stops two tutorials from being built: a video's id is the slug of its
 * scenario's name, so two names with the same slug would write the same files
 * and one video would silently replace the other. A name with no letter or
 * digit has no id at all. Returns one message per problem; none → buildable.
 */
export function tutorialIdProblems(all: TutorialScenario[]): string[] {
  const byId = new Map<string, TutorialScenario[]>()
  for (const s of all) byId.set(slug(s.name), [...(byId.get(slug(s.name)) ?? []), s])
  const where = (s: TutorialScenario) => `"${s.name}" (${s.file})`
  return [...byId].flatMap(([id, same]) => {
    if (!id) return same.map((s) => `${where(s)} has no letter or digit to make a video id from.`)
    if (same.length > 1) return [`${same.map(where).join(', ')} would all build ${id}.mp4: rename all but one.`]
    return []
  })
}

/** Scenarios whose name contains `filter` (case-insensitive); all when no filter. */
export function selectScenarios(all: TutorialScenario[], filter?: string): TutorialScenario[] {
  const needle = filter?.trim().toLowerCase()
  return needle ? all.filter((s) => s.name.toLowerCase().includes(needle)) : all
}

/** A `cucumber-js --name` pattern matching exactly this scenario name. */
export function exactNamePattern(name: string): string {
  return `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`
}
