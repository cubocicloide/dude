/**
 * Integration test: the `ci` init option.
 *
 * Drives the real `dude init` CLI once per CI provider and verifies that exactly
 * that provider's files land and parse: the pull-request pipeline, which runs on
 * pull (merge) requests only; the dependency update config, naming only the
 * ecosystems the project has; the scheduled security scan; the CI docs page.
 * Whether the pipelines actually pass is proved by running them; this guards
 * their shape.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { Project } from '@cubocicloide/dude/testing'

const STACK = './stacks/fastmcp'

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

/** What the server job must run: the local verify loop of fastmcp/. */
const SERVER_MARKERS = ['ruff check', 'ruff format --check', 'mypy app', 'pytest']

// `any`: these walk parsed YAML.
// The review jobs run on pull (merge) requests only; the scheduled jobs never do.
function triggersOnPullRequestsOnly(provider: Provider, doc: any): void {
  const mergeRequest = [{ if: '$CI_PIPELINE_SOURCE == "merge_request_event"' }]
  if (provider === 'github') expect(Object.keys(doc.on)).toEqual(['pull_request'])
  if (provider === 'gitlab') {
    expect(doc.workflow.rules[0]).toEqual(mergeRequest[0])
    expect(doc['.merge-request'].rules).toEqual(mergeRequest)
    for (const job of ['lint', 'server']) expect(doc[job].extends).toBe('.merge-request')
    for (const job of ['renovate']) {
      expect(doc[job].rules).toEqual([{ if: `$SCHEDULED_JOB == "${job}"` }])
    }
  }
  if (provider === 'bitbucket') {
    expect(Object.keys(doc.pipelines).sort()).toEqual(['custom', 'pull-requests'])
  }
}

/** What the security scan runs, on pull requests and scheduled, and how it reports. */
function securityScan(provider: Provider, project: Project, doc: any, withIac: boolean): void {
  if (provider === 'github') {
    const workflow = parse(project.readFile('.github/workflows/security.yml'))
    expect(Object.keys(workflow.on).sort()).toEqual([
      'pull_request',
      'schedule',
      'workflow_dispatch',
    ])
    const steps = workflow.jobs.scan.steps
    const scan = steps.find((s: any) => s.run === 'sh security/scan-all.sh')
    // The images are built, and scanned, on the schedule only.
    expect(scan.env?.SCAN_IMAGES_AS).toBe(
      withIac ? "${{ github.event_name == 'pull_request' && 'none' || '' }}" : undefined,
    )
    const summary = steps.find((s: any) => String(s.run).includes('GITHUB_STEP_SUMMARY'))
    expect(summary.if).toBe('always()')
    const upload = steps.find((s: any) => String(s.uses).startsWith('actions/upload-artifact'))
    expect(upload.if).toBe('always()')
    // The root-owned caches and reports go to the runner user, before anything reads them.
    const chown = steps.findIndex((s: any) => String(s.run).includes('chown -R'))
    expect(steps[chown].if).toBe('always()')
    expect(chown).toBeLessThan(steps.indexOf(upload))
    expect(upload.with.path).toBe('private/sast-reports/')
  }
  if (provider === 'gitlab') {
    const job = doc['security-scan']
    expect(job.services).toEqual(['docker:29-dind'])
    expect(job.script).toEqual(['sh security/scan-all.sh'])
    expect(job.rules).toEqual([
      {
        if: '$CI_PIPELINE_SOURCE == "merge_request_event"',
        ...(withIac ? { variables: { SCAN_IMAGES_AS: 'none' } } : {}),
      },
      { if: '$SCHEDULED_JOB == "security-scan"' },
    ])
    expect(job.artifacts.expose_as).toBe('Security reports')
    expect(job.artifacts.when).toBe('always')
    expect(doc.renovate.script).toEqual(['renovate'])
  }
  if (provider === 'bitbucket') {
    const step = doc.pipelines.custom['security-scan'][0].step
    expect(step.services).toEqual(['docker'])
    // The same step, on pull requests and scheduled: without the images on the first.
    expect(doc.pipelines['pull-requests']['**'][0].parallel.at(-1).step).toEqual(step)
    expect(step.script).toContain(
      'if [ -n "${BITBUCKET_PR_ID:-}" ]; then export SCAN_IMAGES_AS=none; else export SCAN_IMAGES_AS=archive; fi',
    )
    expect(step.script).toContain('sh security/scan-all.sh')
    expect(step.artifacts).toEqual(['private/sast-reports/**'])
    expect(doc.pipelines.custom.renovate[0].step.script).toContain('renovate')
  }
}

function jobNames(provider: Provider, doc: any): string[] {
  if (provider === 'github') return Object.keys(doc.jobs)
  if (provider === 'gitlab') return ['lint', 'server'].filter((j) => doc[j]?.script)
  return doc.pipelines['pull-requests']['**'][0].parallel.map((p: any) => p.step.name)
}

describe('ci: none (the default)', () => {
  let project: Project

  beforeAll(() => {
    project = Project.scaffold({ stack: STACK, prefix: 'dude-ci-none-', flags: ['--yes'] })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('scaffolds no pipeline', () => {
    for (const file of [...Object.values(CI_FILES), ...CI_ONLY_FILES]) {
      expect(project.exists(file), `expected ${file} to be absent`).toBe(false)
    }
    expect(project.readFile('docs/mkdocs.yml')).not.toContain('ci.md')
  })

  it('still ships the scan script, for running every scan locally', () => {
    expect(project.exists('security/scan-all.sh')).toBe(true)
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
          prefix: 'dude-ci-bad-',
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
  describe.each([
    { label: 'without IaC', flags: [], withIac: false },
    { label: 'with IaC', flags: ['--iac', 'aws-ecs'], withIac: true },
  ])('$label', ({ flags, withIac }) => {
    let project: Project
    let text: string
    let doc: unknown

    beforeAll(() => {
      project = Project.scaffold({
        stack: STACK,
        prefix: `dude-ci-${provider}-`,
        flags: ['--yes', '--ci', provider, ...flags],
      })
      text = project.readFile(CI_FILES[provider])
      doc = parse(text)
    }, 60_000)

    afterAll(() => project.cleanup())

    it("scaffolds only this provider's pipeline", () => {
      for (const [other, file] of Object.entries(CI_FILES)) {
        expect(project.exists(file), `${file}`).toBe(other === provider)
      }
    })

    it('records the answer in dude.json', () => {
      const manifest = JSON.parse(project.readFile('dude.json')) as { answers: { ci: string } }
      expect(manifest.answers.ci).toBe(provider)
    })

    it('renders every template expression', () => {
      // GitHub's own expressions are the only `{{` left: `${{ … }}`.
      expect(text.replaceAll('${{', '')).not.toContain('{{')
    })

    it('triggers on pull requests only', () => {
      triggersOnPullRequestsOnly(provider, doc)
    })

    it('runs the lint and the server jobs', () => {
      // On Bitbucket the scan is a step of the same pipeline.
      expect(jobNames(provider, doc)).toHaveLength(provider === 'bitbucket' ? 3 : 2)
      expect(text).toContain('pnpm dude lint')
      for (const marker of SERVER_MARKERS) expect(text).toContain(marker)
    })

    it('scans on pull requests and on a schedule, and keeps the reports', () => {
      securityScan(provider, project, doc, withIac)
    })

    it('ships the dependency update config, naming only what the project has', () => {
      const file = UPDATE_FILES[provider]
      for (const other of new Set(Object.values(UPDATE_FILES))) {
        expect(project.exists(other), other).toBe(other === file)
      }
      if (provider === 'github') {
        const config = parse(project.readFile(file))
        const dirs = (u: any): string[] => u.directories ?? [u.directory]
        const ecosystems = config.updates.map((u: any) => u['package-ecosystem'])
        expect(ecosystems.includes('terraform')).toBe(withIac)
        // The root package.json holds only the dude pins: they move with `dude upgrade`.
        expect(ecosystems).not.toContain('npm')
        const all = config.updates.flatMap(dirs)
        expect(all.some((d: string) => d.startsWith('/iac'))).toBe(withIac)
        const uv = config.updates.find((u: any) => u['package-ecosystem'] === 'uv')
        expect(dirs(uv)).toEqual(['/fastmcp'])
      } else {
        const config = JSON.parse(project.readFile(file))
        expect(config.packageRules).toContainEqual(
          expect.objectContaining({ matchPackageNames: ['@cubocicloide/**'], enabled: false }),
        )
      }
    })

    it('documents the setup in the docs site', () => {
      expect(project.exists('docs/docs/ci.md')).toBe(true)
      expect(project.readFile('docs/mkdocs.yml')).toContain('CI: ci.md')
      const page = project.readFile('docs/docs/ci.md')
      expect(page).not.toContain('{{')
      expect(page.includes('fastmcp/Dockerfile.prod')).toBe(withIac)
    })

    it('points the README to the CI page', () => {
      const readme = project.readFile('README.md')
      expect(readme).toContain(CI_FILES[provider])
      expect(readme).toContain('docs/docs/ci.md')
    })
  })
})
