import { describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  exactNamePattern,
  findTutorialScenarios,
  parseTutorialFeature,
  selectScenarios,
  tutorialIdProblems,
} from './scenarios.js'
import {
  TUTORIALS_DOCS_DIR,
  muxArgs,
  recordBuiltTutorial,
  renderTutorialsPage,
  slug,
  toVtt,
  writeTutorialsPage,
} from './media.js'
import { clipId, holdDurations, readVoiceConfig, speakLines, speakTutorials } from './voice.js'

const tmp = () => mkdtempSync(join(tmpdir(), 'dude-tutorials-'))

const TOUR = `# a comment
@tutorial
Feature: Project tour

  Background:
    Given the application is running
    * the narrator says "Hello."

  Scenario: Project tour
    * the narrator says "Welcome."
    When I click the "increment" button
    * the narrator points at "role=button >> text=Save" and says "Click Save, then \\"Done\\"."

  @smoke
  Scenario: Second
    * the narrator says "Again."
`

describe('parseTutorialFeature', () => {
  it('reads every scenario of a @tutorial feature, background lines first, unescaped', () => {
    const s = parseTutorialFeature(TOUR, 'project_tour.feature')
    expect(s.map((x) => x.name)).toEqual(['Project tour', 'Second'])
    expect(s[0]!.lines).toEqual(['Hello.', 'Welcome.', 'Click Save, then "Done".'])
    expect(s[1]!.lines).toEqual(['Hello.', 'Again.'])
  })

  it('takes a scenario-level tag and skips untagged scenarios', () => {
    const src = `Feature: Mixed
  Scenario: Plain
    * the narrator says "Not a tutorial."
  @tutorial
  Scenario: Tagged
    * the narrator says "A tutorial."
`
    const s = parseTutorialFeature(src, 'mixed.feature')
    expect(s).toEqual([{ name: 'Tagged', file: 'mixed.feature', lines: ['A tutorial.'] }])
  })

  it('reads a @voice:<id> tag, the scenario\'s winning over its feature\'s', () => {
    const src = `@tutorial @voice:feature-voice
Feature: Voices
  Scenario: Inherited
    * the narrator says "From the feature."
  @voice:own-voice
  Scenario: Own
    * the narrator says "Its own."
`
    const s = parseTutorialFeature(src, 'voices.feature')
    expect(s.map((x) => [x.name, x.voice])).toEqual([
      ['Inherited', 'feature-voice'],
      ['Own', 'own-voice'],
    ])
    expect(parseTutorialFeature(TOUR, 'tour.feature')[0]).not.toHaveProperty('voice')
    expect(parseTutorialFeature('@tutorial @voice:\nFeature: X\n  Scenario: Y\n', 'x.feature')[0]).not.toHaveProperty('voice')
  })

  it('ignores features without the tag', () => {
    expect(parseTutorialFeature('Feature: X\n  Scenario: Y\n    * the narrator says "Z"\n', 'x.feature')).toEqual([])
  })
})

describe('scenario selection', () => {
  it('finds features recursively and filters by a case-insensitive name substring', () => {
    const dir = tmp()
    mkdirSync(join(dir, 'nested'))
    writeFileSync(join(dir, 'nested', 'tour.feature'), TOUR)
    writeFileSync(join(dir, 'other.feature'), 'Feature: Other\n  Scenario: O\n')
    const all = findTutorialScenarios(dir)
    expect(all.map((s) => s.name)).toEqual(['Project tour', 'Second'])
    expect(selectScenarios(all, 'TOUR').map((s) => s.name)).toEqual(['Project tour'])
    expect(selectScenarios(all).length).toBe(2)
  })

  it('returns nothing for a missing features folder', () => {
    expect(findTutorialScenarios(join(tmp(), 'absent'))).toEqual([])
  })

  it('builds an exact, escaped cucumber --name pattern', () => {
    expect(exactNamePattern('Sign in (admin)?')).toBe('^Sign in \\(admin\\)\\?$')
    expect(new RegExp(exactNamePattern('a.b')).test('axb')).toBe(false)
  })
})

describe('tutorialIdProblems', () => {
  const t = (name: string, file = 'a.feature') => ({ name, file, lines: [] })

  it('accepts distinct ids', () => {
    expect(tutorialIdProblems([t('Project tour'), t('Adding a page')])).toEqual([])
  })

  it('reports names that would build the same video, wherever they are', () => {
    expect(tutorialIdProblems([t('Project tour'), t('Project  Tour!', 'b.feature'), t('Other')])).toEqual([
      '"Project tour" (a.feature), "Project  Tour!" (b.feature) would all build project-tour.mp4: rename all but one.',
    ])
  })

  it('reports a name with no letter or digit', () => {
    expect(tutorialIdProblems([t('???')])).toEqual(['"???" (a.feature) has no letter or digit to make a video id from.'])
  })
})

describe('media', () => {
  it('slugs a title', () => {
    expect(slug('Project tour: the basics!')).toBe('project-tour-the-basics')
  })

  it('writes one VTT cue per line, for as long as it was held', () => {
    expect(toVtt([{ at: 1500, ms: 2250, text: 'Hi.' }])).toBe(
      'WEBVTT\n\n00:00:01.500 --> 00:00:03.750\nHi.\n',
    )
  })

  it('muxes clips at their offsets, or produces a silent video without clips', () => {
    const voiced = muxArgs('in.webm', [{ file: 'a.mp3', at: 100 }, { file: 'b.mp3', at: 2500.4 }], 'out.mp4')
    expect(voiced).toContain('[1:a]adelay=100:all=1[a0];[2:a]adelay=2500:all=1[a1];[a0][a1]amix=inputs=2:normalize=0[aout]')
    expect(voiced.slice(-1)).toEqual(['out.mp4'])
    const silent = muxArgs('in.webm', [], 'out.mp4')
    expect(silent).not.toContain('-filter_complex')
    expect(silent).toEqual(expect.arrayContaining(['-i', 'in.webm', 'libx264']))
  })
})

describe('writeTutorialsPage', () => {
  it('does nothing for a project without the tutorials folder', () => {
    expect(writeTutorialsPage(tmp())).toBe(false)
  })

  it('writes the how-to page when no video is on disk', () => {
    const root = tmp()
    mkdirSync(join(root, TUTORIALS_DOCS_DIR), { recursive: true })
    expect(writeTutorialsPage(root)).toBe(true)
    const page = readFileSync(join(root, TUTORIALS_DOCS_DIR, 'index.md'), 'utf8')
    expect(page).toBe(renderTutorialsPage([]))
    expect(page).toContain('dude tutorials')
    expect(page).not.toContain('<video')
  })

  it('lists only videos that exist, with their recorded titles', () => {
    const root = tmp()
    const dir = join(root, TUTORIALS_DOCS_DIR)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'project-tour.mp4'), '')
    recordBuiltTutorial(root, 'project-tour', 'Project tour')
    recordBuiltTutorial(root, 'deleted', 'Deleted one') // its .mp4 is gone
    writeTutorialsPage(root)
    const page = readFileSync(join(dir, 'index.md'), 'utf8')
    expect(page).toContain('## Project tour')
    expect(page).toContain('src="project-tour.mp4"')
    expect(page).toContain('src="project-tour.vtt"')
    expect(page).not.toContain('Deleted one')
  })
})

describe('voice', () => {
  it('prefers the environment, falls back to .env, then to the defaults', () => {
    const root = tmp()
    writeFileSync(join(root, '.env'), 'ELEVENLABS_API_KEY=from-file\nELEVENLABS_MODEL=m-file\nOTHER=x\n')
    expect(readVoiceConfig(root, { ELEVENLABS_API_KEY: 'from-env' })).toEqual({
      apiKey: 'from-env',
      voiceId: '21m00Tcm4TlvDq8ikWAM',
      model: 'm-file',
    })
    expect(readVoiceConfig(tmp(), {}).apiKey).toBeUndefined()
    expect(readVoiceConfig(root, { ELEVENLABS_API_KEY: '' }).apiKey).toBe('from-file')
  })

  it('keys clips by voice, model and text', () => {
    const v = { voiceId: 'v', model: 'm' }
    expect(clipId('a', v)).toBe(clipId('a', v))
    expect(clipId('a', v)).not.toBe(clipId('a', { voiceId: 'v', model: 'other' }))
  })

  it('fetches each line once, reuses the cache, and never puts the key in an error', async () => {
    const cache = join(tmp(), 'cache')
    const voice = { apiKey: 'secret-key', voiceId: 'v', model: 'm' }
    const fetchOk = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200 }))
    const deps = { fetch: fetchOk as unknown as typeof fetch, probeMs: () => 1234, log: () => {} }

    const first = await speakLines(['One.', 'Two.', 'One.'], voice, cache, deps)
    expect(fetchOk).toHaveBeenCalledTimes(2)
    expect(first.get('One.')!.ms).toBe(1234)
    expect(existsSync(first.get('Two.')!.file)).toBe(true)
    const [url, init] = fetchOk.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toContain('/v1/text-to-speech/v?')
    expect(JSON.parse(String(init.body))).toEqual({ text: 'One.', model_id: 'm' })

    await speakLines(['One.', 'Two.'], voice, cache, deps)
    expect(fetchOk).toHaveBeenCalledTimes(2) // all cached

    const fetchErr = vi.fn(async () => new Response('quota exceeded', { status: 401 }))
    await expect(
      speakLines(['Three.'], voice, cache, { ...deps, fetch: fetchErr as unknown as typeof fetch }),
    ).rejects.toThrow(/^ElevenLabs 401: quota exceeded$/)
  })

  it('voices each tutorial in its own voice or the project\'s, and holds a line for its longest clip', async () => {
    const cache = join(tmp(), 'cache')
    const voice = { apiKey: 'k', voiceId: 'project', model: 'm' }
    const fetchOk = vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 }))
    const lengths: Record<string, number> = {}
    let n = 0
    const deps = {
      fetch: fetchOk as unknown as typeof fetch,
      probeMs: (file: string) => (lengths[file] ??= 1000 + ++n),
      log: () => {},
    }

    const byVoice = await speakTutorials(
      [{ lines: ['Hello.', 'Bye.'] }, { lines: ['Hello.'], voice: 'other' }],
      voice,
      cache,
      deps,
    )
    expect([...byVoice.keys()]).toEqual(['project', 'other'])
    expect(fetchOk).toHaveBeenCalledTimes(3)
    const urls = fetchOk.mock.calls.map((c) => String((c as unknown as [string])[0]))
    expect(urls.filter((u) => u.includes('/text-to-speech/other?'))).toHaveLength(1)
    const projectHello = byVoice.get('project')!.get('Hello.')!
    const otherHello = byVoice.get('other')!.get('Hello.')!
    expect(projectHello.file).not.toBe(otherHello.file)

    expect(holdDurations(byVoice)).toEqual({
      'Hello.': Math.max(projectHello.ms, otherHello.ms),
      'Bye.': byVoice.get('project')!.get('Bye.')!.ms,
    })
  })
})
