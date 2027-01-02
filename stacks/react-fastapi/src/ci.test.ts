/**
 * Integration test: the `ci` init option.
 *
 * Drives the real `dude init` CLI once per CI provider and verifies that exactly
 * that provider's files land and parse: the pull-request pipeline, which runs on
 * pull (merge) requests only and starts service containers only for what was
 * selected; the dependency update config, naming only the ecosystems the project
 * has; the scheduled security scan; the CI docs page. Whether the pipelines
 * actually pass is proved by running them; this guards their shape.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { Project } from '@cubocicloide/dude/testing'

const STACK = './stacks/react-fastapi'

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
  '.github/workflows/tutorials.yml',
  'renovate.json',
  'docs/docs/ci.md',
]

/** What the backend job must run, by whether PostgreSQL was selected. */
function backendMarkers(withPostgres: boolean): string[] {
  return [
    'ruff check',
    'ruff format --check',
    'mypy app',
    ...(withPostgres ? ['alembic upgrade head', 'alembic check'] : []),
    'app.openapi()',
    'dude api sync',
    'pytest',
  ]
}

// `any`: these walk parsed YAML.
// The review jobs run on pull (merge) requests only; the scheduled jobs never do.
function triggersOnPullRequestsOnly(provider: Provider, doc: any): void {
  const mergeRequest = [{ if: '$CI_PIPELINE_SOURCE == "merge_request_event"' }]
  if (provider === 'github') expect(Object.keys(doc.on)).toEqual(['pull_request'])
  if (provider === 'gitlab') {
    expect(doc.workflow.rules[0]).toEqual(mergeRequest[0])
    expect(doc['.merge-request'].rules).toEqual(mergeRequest)
    for (const job of ['lint', 'backend']) expect(doc[job].extends).toBe('.merge-request')
    for (const job of ['renovate', 'tutorials']) {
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

/** The tutorial videos: off by default, and kept as an artifact when run. */
function tutorials(provider: Provider, project: Project, doc: any): void {
  let text: string
  if (provider === 'github') {
    text = project.readFile('.github/workflows/tutorials.yml')
    const workflow = parse(text)
    expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch'])
    const steps = workflow.jobs.tutorials.steps
    const upload = steps.find((s: any) => String(s.uses).startsWith('actions/upload-artifact'))
    expect(upload.if).toBe('always()')
    expect(upload.with.path).toContain('docs/docs/tutorials/*.mp4')
    const run = steps.find((s: any) => s.run === 'pnpm dude tutorials')
    expect(run.env.ELEVENLABS_API_KEY).toBe('${{ secrets.ELEVENLABS_API_KEY }}')
    // .env is not committed: the project's voice comes from repository variables.
    expect(run.env.ELEVENLABS_VOICE_ID).toBe('${{ vars.ELEVENLABS_VOICE_ID }}')
  } else if (provider === 'gitlab') {
    const job = doc.tutorials
    text = JSON.stringify(job)
    expect(job.rules).toEqual([{ if: '$SCHEDULED_JOB == "tutorials"' }])
    expect(job.services).toEqual([{ name: 'docker:29-dind', alias: 'docker' }])
    expect(job.artifacts.when).toBe('always')
    expect(job.artifacts.paths).toContain('docs/docs/tutorials/*.mp4')
  } else {
    // A custom pipeline runs only when started by hand or by a schedule.
    const step = doc.pipelines.custom.tutorials[0].step
    text = JSON.stringify(step)
    expect(step.services).toEqual(['docker-tutorials'])
    expect(doc.definitions.services['docker-tutorials'].type).toBe('docker')
    expect(step.artifacts).toContain('docs/docs/tutorials/*.mp4')
  }
  for (const marker of [
    'docker compose up --build --detach',
    'playwright install --with-deps chromium',
    'ffmpeg',
    '/api/health',
    'pnpm dude tutorials',
  ]) {
    expect(text, marker).toContain(marker)
  }
}

function jobNames(provider: Provider, doc: any): string[] {
  if (provider === 'github') return Object.keys(doc.jobs)
  if (provider === 'gitlab') return ['lint', 'backend'].filter((j) => doc[j]?.script)
  return doc.pipelines['pull-requests']['**'][0].parallel.map((p: any) => p.step.name)
}

function services(provider: Provider, doc: any): string[] {
  if (provider === 'github') return Object.keys(doc.jobs.backend.services ?? {})
  if (provider === 'gitlab') return (doc.backend.services ?? []).map((s: any) => s.alias)
  return doc.pipelines['pull-requests']['**'][0].parallel[1].step.services ?? []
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
    {
      label: 'with postgres and celery',
      flags: ['--database', 'postgres', '--celery'],
      withServices: true,
    },
    { label: 'with no services', flags: [], withServices: false },
    {
      label: 'with IaC',
      flags: ['--iac', 'aws-eks', '--database', 'postgres', '--celery'],
      withServices: true,
      withIac: true,
    },
  ])('$label', ({ flags, withServices, withIac = false }) => {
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

    it('runs the lint and the backend jobs', () => {
      // On Bitbucket the scan is a step of the same pipeline.
      expect(jobNames(provider, doc)).toHaveLength(provider === 'bitbucket' ? 3 : 2)
      expect(text).toContain('pnpm dude review')
      for (const marker of backendMarkers(withServices)) expect(text).toContain(marker)
    })

    it('checks the migrations only when there is a database', () => {
      expect(text.includes('alembic')).toBe(withServices)
    })

    it('scans on pull requests and on a schedule, and keeps the reports', () => {
      securityScan(provider, project, doc, withIac)
    })

    it('builds the tutorial videos only on demand, and keeps them', () => {
      tutorials(provider, project, doc)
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
        const all = config.updates.flatMap(dirs)
        expect(all.some((d: string) => d.startsWith('/iac'))).toBe(withIac)
        expect(all.includes('/iac/helm/app')).toBe(withIac && true)
        // The dude pins (the root package.json) move with `dude upgrade`, never alone.
        const npm = config.updates.find((u: any) => u['package-ecosystem'] === 'npm')
        expect(dirs(npm)).toEqual(['/frontend', '/e2e'])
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
      expect(project.readFile('docs/docs/ci.md')).not.toContain('{{')
    })

    it('starts the services the answers need, and only those', () => {
      expect(services(provider, doc).sort()).toEqual(withServices ? ['postgres', 'redis'] : [])
    })
  })
})
