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
 */
import { readFileSync, readdirSync } from 'node:fs'
import path from 'pathe'

export const TUTORIAL_TAG = '@tutorial'

export interface TutorialScenario {
  /** The scenario's name — also the video's title. */
  name: string
  /** Feature file, relative to the features directory. */
  file: string
  /** Narration lines in order, unescaped exactly as Cucumber passes them to the step. */
  lines: string[]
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
      scenarios.push({ name: current.name, file, lines: [...background, ...current.lines] })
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
        current = { name: title!.trim(), file, lines: [], tagged: tags.includes(TUTORIAL_TAG) }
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

/** Scenarios whose name contains `filter` (case-insensitive); all when no filter. */
export function selectScenarios(all: TutorialScenario[], filter?: string): TutorialScenario[] {
  const needle = filter?.trim().toLowerCase()
  return needle ? all.filter((s) => s.name.toLowerCase().includes(needle)) : all
}

/** A `cucumber-js --name` pattern matching exactly this scenario name. */
export function exactNamePattern(name: string): string {
  return `^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`
}
