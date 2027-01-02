/**
 * Integration test: the `ci` init option.
 *
 * Drives the real `dude init` CLI once per CI provider and verifies that exactly
 * that provider's files land and parse: the pull-request pipeline, which runs on
 * pull (merge) requests only; the dependency update config; the scheduled security
 * scan; the CI docs page. Whether the pipelines actually pass is proved by running
 * them; this guards their shape.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { Project } from '@cubocicloide/dude/testing'

const STACK = './stacks/tauri'

const CI_FILES = {
  github: '.github/workflows/pull-request.yml',
  gitlab: '.gitlab-ci.yml',
  bitbucket: 'bitbucket-pipelines.yml',
} as const
type Provider = keyof typeof CI_FILES
const PROVIDERS = Object.keys(CI_FILES) as Provider[]

/** The dependency update config: Dependabot on GitHub, Renovate elsewhere. */
const UPDATE_FILES = {
  github: '.github/dependabot.yml',
  gitlab: 'renovate.json',
  bitbucket: 'renovate.json',
} as const
/** Files only a CI provider scaffolds, beyond its pipeline. */
const CI_ONLY_FILES = [
  '.github/dependabot.yml',
  '.github/workflows/security.yml',
  'renovate.json',
  'docs/docs/ci.md',
]

/** What the pull-request job must run, in this order. */
const CHECKS = [
  'pnpm dude review',
  'pnpm dude test',
  'pnpm run --if-present test',
  'pnpm tauri build --debug --no-bundle',
]
const SCAN = 'pnpm dude security scan'

// `any`: these walk parsed YAML.
/** The commands of the pull-request job, and of the scheduled scan. */
function commands(provider: Provider, project: Project, doc: any): { checks: string[]; scan: any } {
  if (provider === 'github') {
    expect(Object.keys(doc.on)).toEqual(['pull_request'])
    const scan = parse(project.readFile('.github/workflows/security.yml'))
    expect(Object.keys(scan.on).sort()).toEqual(['pull_request', 'schedule', 'workflow_dispatch'])
    return { checks: doc.jobs.checks.steps.map((s: any) => s.run).filter(Boolean), scan }
  }
  if (provider === 'gitlab') {
    const mergeRequest = [{ if: '$CI_PIPELINE_SOURCE == "merge_request_event"' }]
    expect(doc['.merge-request'].rules).toEqual(mergeRequest)
    expect(doc.checks.extends).toBe('.merge-request')
    expect(doc.renovate.rules).toEqual([{ if: '$SCHEDULED_JOB == "renovate"' }])
    expect(doc['security-scan'].rules).toEqual([
      ...mergeRequest,
      { if: '$SCHEDULED_JOB == "security-scan"' },
    ])
    return { checks: doc.checks.script, scan: doc['security-scan'] }
  }
  expect(Object.keys(doc.pipelines).sort()).toEqual(['custom', 'pull-requests'])
  const [checks, scan] = doc.pipelines['pull-requests']['**'][0].parallel
  // The same step, on pull requests and scheduled.
  expect(scan.step).toEqual(doc.pipelines.custom['security-scan'][0].step)
  return { checks: checks.step.script, scan: scan.step }
}

describe('ci: none (the default)', () => {
  let project: Project

  beforeAll(() => {
    project = Project.scaffold({ stack: STACK, prefix: 'dude-tauri-ci-none-', flags: ['--yes'] })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('scaffolds no pipeline, and mentions none', () => {
    for (const file of [...Object.values(CI_FILES), ...CI_ONLY_FILES]) {
      expect(project.exists(file), `expected ${file} to be absent`).toBe(false)
    }
    expect(project.readFile('docs/mkdocs.yml')).not.toContain('ci.md')
    expect(project.readFile('docs/docs/dude.md')).not.toContain('ci.md')
    expect(project.readFile('README.md')).not.toContain('Pull-request checks')
  })
})

describe('ci: an unknown provider', () => {
  // `toString`: a key every object inherits, which must not pass for a provider.
  it.each(['circleci', 'toString'])(
    'fails `dude init` on "%s" and names the choices',
    (name) => {
      expect(() =>
        Project.scaffold({
          stack: STACK,
          prefix: 'dude-tauri-ci-bad-',
          flags: ['--yes', '--ci', name],
        }),
      ).toThrow(
        new RegExp(`Unknown CI provider "${name}": choose one of none, github, gitlab, bitbucket`),
      )
    },
    60_000,
  )
})

describe.each(PROVIDERS)('ci: %s', (provider) => {
  let project: Project
  let text: string
  let doc: any

  beforeAll(() => {
    project = Project.scaffold({
      stack: STACK,
      prefix: `dude-tauri-ci-${provider}-`,
      flags: ['--yes', '--ci', provider],
    })
    text = project.readFile(CI_FILES[provider])
    doc = parse(text)
  }, 60_000)

  afterAll(() => project.cleanup())

  it("scaffolds only this provider's files", () => {
    for (const [other, file] of Object.entries(CI_FILES)) {
      expect(project.exists(file), file).toBe(other === provider)
    }
    for (const file of new Set(Object.values(UPDATE_FILES))) {
      expect(project.exists(file), file).toBe(file === UPDATE_FILES[provider])
    }
    expect(project.exists('.github/workflows/security.yml')).toBe(provider === 'github')
  })

  it('records the answer in dude.json', () => {
    const manifest = JSON.parse(project.readFile('dude.json')) as { answers: { ci: string } }
    expect(manifest.answers.ci).toBe(provider)
  })

  it('renders every template expression', () => {
    // GitHub's own expressions are the only `{{` left: `${{ … }}`.
    for (const file of [CI_FILES[provider], 'docs/docs/ci.md', 'README.md', 'docs/mkdocs.yml']) {
      expect(project.readFile(file).replaceAll('${{', ''), file).not.toContain('{{')
    }
  })

  it('runs the local checks on pull requests only, after the system libraries and Rust', () => {
    const { checks } = commands(provider, project, doc)
    expect(checks.slice(-CHECKS.length)).toEqual(CHECKS)
    expect(text).toContain('libwebkit2gtk-4.1-dev')
    expect(text).toMatch(/rustup.*--component clippy,rustfmt/)
  })

  it('scans on pull requests and on a schedule, and keeps the reports', () => {
    const { scan } = commands(provider, project, doc)
    if (provider === 'github') {
      const steps = scan.jobs.scan.steps
      const at = (match: (s: any) => boolean) => steps.findIndex(match)
      const upload = at((s) => String(s.uses).startsWith('actions/upload-artifact'))
      // The root-owned caches and reports go to the runner user, before anything reads them.
      const chown = at((s) => String(s.run).includes('chown -R'))
      expect(at((s) => s.run === SCAN)).toBeGreaterThan(-1)
      expect(at((s) => s.run === SCAN)).toBeLessThan(chown)
      expect(chown).toBeLessThan(upload)
      expect([steps[chown].if, steps[upload].if]).toEqual(['always()', 'always()'])
      const summary = at((s) => String(s.run).includes('GITHUB_STEP_SUMMARY'))
      expect(summary).toBeGreaterThan(chown)
      expect(steps[summary].if).toBe('always()')
      expect(steps[upload].with.path).toBe('private/sast-reports/')
    } else {
      expect(scan.script).toContain(SCAN)
      expect(JSON.stringify(scan.artifacts)).toContain('private/sast-reports/')
    }
    expect(JSON.stringify(scan)).toContain('private/security-cache')
  })

  it('updates npm, the crates and the actions, and leaves the dude pins alone', () => {
    const config = project.readFile(UPDATE_FILES[provider])
    if (provider === 'github') {
      const { updates } = parse(config)
      expect(updates.map((u: any) => [u['package-ecosystem'], u.directory])).toEqual([
        ['npm', '/'],
        ['cargo', '/src-tauri'],
        ['github-actions', '/'],
      ])
      expect(updates[0].ignore).toEqual([{ 'dependency-name': '@cubocicloide/*' }])
    } else {
      expect(JSON.parse(config).packageRules).toContainEqual(
        expect.objectContaining({ matchPackageNames: ['@cubocicloide/**'], enabled: false }),
      )
    }
  })

  it('documents the setup, in the docs site and the README', () => {
    expect(project.readFile('docs/mkdocs.yml')).toContain('CI: ci.md')
    expect(project.readFile('docs/docs/dude.md')).toContain('[CI](ci.md)')
    const readme = project.readFile('README.md')
    expect(readme).toContain(CI_FILES[provider])
    expect(readme).toContain('docs/docs/ci.md')
  })

  it('passes structural lint', () => {
    const result = project.run('lint')
    expect(result.status, result.stdout + result.stderr).toBe(0)
  })
})
