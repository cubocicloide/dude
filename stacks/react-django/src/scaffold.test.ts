/**
 * Integration test: scaffold option matrix.
 *
 * Drives the real `dude init` CLI (via the Project helper) for each
 * combination of stack options, then verifies — from a customer's point of
 * view — that:
 *
 *   1. the right template overlays were applied (and the disabled ones were not),
 *   2. docker-compose.yml gained exactly the services the options imply, and
 *   3. `dude lint` exits 0 on the freshly-scaffolded project.
 *
 * This is the only place the postgres/s3/celery/celerybeat/django-tasks overlays
 * and their `withPostgres`/`withS3`/`withCelery`/`withRedis`/`withDjangoTasks`
 * Handlebars conditionals are
 * exercised end-to-end. Unit tests cover individual lint rules; this proves the
 * variants a user can actually select all scaffold into a lint-clean project.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Project } from '@cubocicloide/dude/testing'

interface Variant {
  /** Suite label and tmpdir prefix. */
  name: string
  /** Flags appended after `--yes` when invoking `dude init`. */
  flags: string[]
  /** Files that must exist (overlay was applied). */
  present: string[]
  /** Files that must NOT exist (overlay was skipped). */
  absent: string[]
  /** Service/section markers that must appear in docker-compose.yml. */
  composeIncludes: string[]
  /** Markers that must NOT appear in docker-compose.yml. */
  composeExcludes: string[]
}

const POSTGRES_FILES = ['.dude/commands/reset.ts']
const S3_FILES = ['backend/apps/files/models.py', 'backend/apps/files/views.py']
const CELERY_FILES = ['backend/config/celery.py', 'backend/apps/core/tasks.py']
// celery and django-tasks both ship apps/core/tasks.py; celery.py tells them apart.
const DJANGO_TASKS_FILES = ['backend/apps/core/tasks.py', 'backend/apps/core/tests/test_tasks.py']
const CELERYBEAT_FILES = [
  'backend/apps/core/tasks_scheduled.py',
  'backend/apps/core/tests/test_beat_schedule.py',
]

const VARIANTS: Variant[] = [
  {
    name: 'base',
    flags: [],
    present: [
      'backend/apps/users/models.py',
      'backend/config/settings/base.py',
      // Narrated tutorials (#197): the recorder and the example; `dude tutorials` does the rest.
      // Its own pnpm project, for the semver override (#252).
      'e2e/pnpm-workspace.yaml',
      'e2e/support/tutorial.ts',
      'e2e/features/project_tour.feature',
      'e2e/steps/project_tour.steps.ts',
      // The default tutorial set (#220).
      'e2e/features/users_end_to_end.feature',
      'e2e/steps/users_end_to_end.steps.ts',
      'e2e/pages/UsersPage.ts',
      'e2e/features/adding_a_feature.feature',
      'e2e/steps/adding_a_feature.steps.ts',
      'docs/docs/tutorials/.gitignore',
      '.claude/skills/create-tutorial/SKILL.md',
    ],
    absent: [
      ...POSTGRES_FILES,
      ...S3_FILES,
      ...CELERY_FILES,
      ...CELERYBEAT_FILES,
      // Generated per machine, never shipped: the page would point at videos a clone lacks.
      'docs/docs/tutorials/index.md',
      'e2e/tutorials/build.ts',
    ],
    composeIncludes: [],
    composeExcludes: ['postgres:', 'minio:', 'redis:', 'celery_worker:', 'celery_beat:'],
  },
  {
    name: 'postgres',
    flags: ['--database', 'postgres'],
    present: POSTGRES_FILES,
    absent: [...S3_FILES, ...CELERY_FILES, ...CELERYBEAT_FILES],
    composeIncludes: ['postgres:'],
    composeExcludes: ['minio:', 'redis:', 'celery_worker:', 'celery_beat:'],
  },
  {
    name: 's3',
    flags: ['--storage', 's3'],
    present: S3_FILES,
    absent: [...POSTGRES_FILES, ...CELERY_FILES, ...CELERYBEAT_FILES],
    // S3 locally means MinIO (server + one-shot bucket setup).
    composeIncludes: ['minio:', 'minio_setup:'],
    composeExcludes: ['postgres:', 'redis:', 'celery_worker:', 'celery_beat:'],
  },
  {
    name: 'django-tasks',
    flags: ['--tasks', 'django'],
    present: DJANGO_TASKS_FILES,
    absent: [...POSTGRES_FILES, ...S3_FILES, 'backend/config/celery.py', ...CELERYBEAT_FILES],
    // django.tasks runs off the database queue: a worker, but no broker/monitor.
    composeIncludes: ['task_worker:'],
    composeExcludes: ['redis:', 'celery_worker:', 'flower:', 'celery_beat:'],
  },
  {
    name: 'tasks-celery',
    flags: ['--tasks', 'celery'],
    present: CELERY_FILES,
    absent: [...POSTGRES_FILES, ...S3_FILES, ...CELERYBEAT_FILES],
    composeIncludes: ['redis:', 'celery_worker:', 'flower:'],
    composeExcludes: ['postgres:', 'minio:', 'celery_beat:', 'task_worker:'],
  },
  {
    // Retired boolean flag, kept as a hidden alias of --tasks celery.
    name: 'celery',
    flags: ['--celery'],
    present: CELERY_FILES,
    absent: [...POSTGRES_FILES, ...S3_FILES, ...CELERYBEAT_FILES],
    // Celery implies Redis as broker/result backend.
    composeIncludes: ['redis:', 'celery_worker:'],
    composeExcludes: ['postgres:', 'minio:', 'celery_beat:'],
  },
  {
    // Retired boolean flag, kept as a hidden alias of --tasks celery-beat.
    name: 'celerybeat',
    flags: ['--celeryBeat'],
    // Celery Beat auto-enables Celery, so both overlays land.
    present: [...CELERY_FILES, ...CELERYBEAT_FILES],
    absent: [...POSTGRES_FILES, ...S3_FILES],
    composeIncludes: ['redis:', 'celery_worker:', 'celery_beat:'],
    composeExcludes: ['postgres:', 'minio:'],
  },
  {
    // aws-ecs runs PostgreSQL on RDS, so it implies --database postgres (#222).
    name: 'iac-aws-ecs',
    flags: ['--iac', 'aws-ecs'],
    present: [...POSTGRES_FILES, 'iac/terraform/main.tf', 'backend/Dockerfile.prod'],
    absent: [...S3_FILES, ...CELERY_FILES, ...CELERYBEAT_FILES],
    composeIncludes: ['postgres:'],
    composeExcludes: ['minio:', 'redis:', 'celery_worker:', 'celery_beat:'],
  },
  {
    name: 'full',
    flags: ['--database', 'postgres', '--storage', 's3', '--tasks', 'celery-beat'],
    present: [...POSTGRES_FILES, ...S3_FILES, ...CELERY_FILES, ...CELERYBEAT_FILES],
    absent: [],
    composeIncludes: ['postgres:', 'minio:', 'redis:', 'celery_worker:', 'celery_beat:'],
    composeExcludes: ['task_worker:'],
  },
]

describe.each(VARIANTS)('scaffold variant: $name', (variant) => {
  let project: Project

  beforeAll(() => {
    project = Project.scaffold({
      stack: './stacks/react-django',
      prefix: `dude-${variant.name}-`,
      flags: ['--yes', ...variant.flags],
    })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('applies the enabled overlays', () => {
    for (const file of variant.present) {
      expect(project.exists(file), `expected ${file} to exist`).toBe(true)
    }
  })

  it('omits the disabled overlays', () => {
    for (const file of variant.absent) {
      expect(project.exists(file), `expected ${file} to be absent`).toBe(false)
    }
  })

  it('renders docker-compose.yml with the right services', () => {
    const compose = project.readFile('docker-compose.yml')
    for (const marker of variant.composeIncludes) {
      expect(compose, `compose should contain "${marker}"`).toContain(marker)
    }
    for (const marker of variant.composeExcludes) {
      expect(compose, `compose should not contain "${marker}"`).not.toContain(marker)
    }
  })

  it('keeps pnpm settings out of package.json, which pnpm 11+ no longer reads', () => {
    for (const file of ['frontend/package.json', 'e2e/package.json']) {
      const pkg = JSON.parse(project.readFile(file)) as Record<string, unknown>
      expect(pkg['pnpm'], `${file} should have no "pnpm" field`).toBeUndefined()
    }
    expect(project.readFile('e2e/pnpm-workspace.yaml')).toContain("'semver@7.8.5': 7.8.6")
    // pnpm 9 ignores the override: its lockfile would fail CI's frozen install.
    const e2e = JSON.parse(project.readFile('e2e/package.json')) as { engines?: { pnpm?: string } }
    expect(e2e.engines?.pnpm).toBe('>=10')
  })

  // #297: the home page named Swagger and linked a ReDoc the backend does not serve.
  it('links the home page to the API reference, through the /api proxy', () => {
    const home = project.readFile('frontend/src/pages/index.tsx')
    expect(home).toContain('<Link href="/api/docs/" target="_blank">')
    expect(home).toContain('API reference')
    expect(home).not.toMatch(/swagger|redoc/i)
  })

  it('passes `dude lint` on the fresh scaffold', () => {
    const result = project.run('lint')
    if (result.status !== 0) process.stdout.write(result.stdout + result.stderr + '\n')
    expect(result.status).toBe(0)
  })

  it('pins both the CLI and the stack in package.json, in lockstep with dude.json', () => {
    const pkg = JSON.parse(project.readFile('package.json')) as {
      devDependencies?: Record<string, string>
    }
    const manifest = JSON.parse(project.readFile('dude.json')) as {
      stack: string
      stackVersion: string
    }
    const deps = pkg.devDependencies ?? {}

    // The CLI must be pinned so `pnpm install` provisions a reproducible version.
    expect(deps['@cubocicloide/dude'], 'CLI must be pinned in devDependencies').toBeTruthy()

    // The stack must be pinned too, at exactly the version dude.json records —
    // so the package manager (not dude's runtime cache) resolves it.
    expect(deps[manifest.stack], `stack ${manifest.stack} must be pinned`).toBe(
      manifest.stackVersion,
    )
  })
})

describe('--iac aws-ecs implies --database postgres', () => {
  let project: Project

  beforeAll(() => {
    // `--database none` given explicitly: the implication still wins, because
    // the infrastructure has no database but RDS PostgreSQL.
    project = Project.scaffold({
      stack: './stacks/react-django',
      prefix: 'dude-iac-db-',
      flags: ['--yes', '--database', 'none', '--iac', 'aws-ecs'],
    })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('records the PostgreSQL answer in dude.json', () => {
    const manifest = JSON.parse(project.readFile('dude.json')) as {
      answers: Record<string, unknown>
    }
    expect(manifest.answers.database).toBe('postgres')
  })

  it('gives the backend its PostgreSQL driver', () => {
    expect(project.readFile('backend/pyproject.toml')).toContain('psycopg[binary]')
  })
})
