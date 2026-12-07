/**
 * Integration test: the `ci` init option.
 *
 * Drives the real `dude init` CLI once per CI provider and verifies that exactly
 * that provider's pull-request pipeline lands, that it parses, that it triggers on
 * pull (merge) requests only, and that it follows the answers: service containers
 * only for what was selected. Whether the pipeline actually passes is proved by
 * running it; this guards its shape.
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
function triggersOnPullRequestsOnly(provider: Provider, doc: any): void {
  if (provider === 'github') expect(Object.keys(doc.on)).toEqual(['pull_request'])
  if (provider === 'gitlab') {
    expect(doc.workflow.rules).toEqual([{ if: '$CI_PIPELINE_SOURCE == "merge_request_event"' }])
  }
  if (provider === 'bitbucket') expect(Object.keys(doc.pipelines)).toEqual(['pull-requests'])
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
    for (const file of Object.values(CI_FILES)) {
      expect(project.exists(file), `expected ${file} to be absent`).toBe(false)
    }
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
  ])('$label', ({ flags, withServices }) => {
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
      expect(jobNames(provider, doc)).toHaveLength(2)
      expect(text).toContain('pnpm dude review')
      for (const marker of backendMarkers(withServices)) expect(text).toContain(marker)
    })

    it('checks the migrations only when there is a database', () => {
      expect(text.includes('alembic')).toBe(withServices)
    })

    it('starts the services the answers need, and only those', () => {
      expect(services(provider, doc).sort()).toEqual(withServices ? ['postgres', 'redis'] : [])
    })
  })
})
