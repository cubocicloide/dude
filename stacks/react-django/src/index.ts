import { existsSync, readFileSync } from 'node:fs'
import path from 'pathe'
import yaml from 'yaml'
import type { OpenAPI3 } from 'openapi-typescript'
import {
  defineStack,
  renderTemplateTree,
  defineCheatsheetCommand,
  defineDocsCommand,
  defineExplainCommand,
  defineTutorialsCommand,
} from '@cubocicloide/dude'
import {
  syncCommand,
  reviewCommand as apiReviewCommand,
  generateClientFromSpec,
} from './commands/api/index.js'
import {
  makemigrationCommand,
  migrateCommand,
  rollbackCommand,
  superuserCommand,
} from './commands/db/index.js'
import { iacCommands } from './commands/iac/index.js'
import { downCommand } from './commands/down/index.js'
import { formatCommand } from './commands/format/index.js'
import { lintCommand } from './commands/lint/index.js'
import { logsCommand } from './commands/logs/index.js'
import { reviewCommand } from './commands/review/index.js'
import {
  securityScanCommand,
  securityAcceptCommand,
  securityVerifyCommand,
} from './commands/security/index.js'
import { shellCommand } from './commands/shell/index.js'
import { testCommand } from './commands/test/index.js'
import { upCommand } from './commands/up/index.js'
import { TASK_CHOICES, tasksChoice } from './tasks.js'

// The pull-request pipeline `dude init --ci <provider>` scaffolds: the overlay
// that renders it and the file it lands in. `none` scaffolds nothing.
const CI_PROVIDERS: Record<string, { overlay: string; file: string } | null> = {
  none: null,
  github: { overlay: 'ci-github', file: '.github/workflows/pull-request.yml' },
  gitlab: { overlay: 'ci-gitlab', file: '.gitlab-ci.yml' },
  bitbucket: { overlay: 'ci-bitbucket', file: 'bitbucket-pipelines.yml' },
}

function ciProvider(answer: unknown): { overlay: string; file: string } | null {
  const name = String(answer ?? 'none')
  // Own keys only: `in` would let `--ci toString` through.
  if (!Object.hasOwn(CI_PROVIDERS, name)) {
    throw new Error(
      `Unknown CI provider "${name}": choose one of ${Object.keys(CI_PROVIDERS).join(', ')}.`,
    )
  }
  return CI_PROVIDERS[name] ?? null
}

// --iac aws-ecs always runs PostgreSQL on RDS: a SQLite file cannot survive
// Fargate's task storage. It implies --database postgres, so the backend gets its
// driver and local development runs the same database as production (#222).
function databaseIsPostgres(answers: Record<string, unknown>): boolean {
  return answers.database === 'postgres' || answers.iac === 'aws-ecs'
}

export default defineStack({
  name: 'react-django',
  version: '0.1.0',
  // Not raised for `hidden` variables: an older CLI just also asks the two
  // celery aliases, which tasksChoice() still resolves correctly.
  minDudeVersion: '0.1.0',
  description: 'React (Vite + TypeScript) frontend with a Django REST Framework backend.',

  variables: [
    {
      name: 'projectName',
      type: 'string',
      prompt: 'Project name',
      pattern: '^[a-z][a-z0-9-]*$',
      default: 'my-app',
    },
    {
      name: 'database',
      type: 'select',
      prompt: 'Database (none = SQLite file, fine for dev)',
      choices: ['none', 'postgres'],
      default: 'none',
    },
    {
      name: 'storage',
      type: 'select',
      prompt: 'File storage (s3 = S3-compatible object storage; MinIO locally)',
      choices: ['none', 's3'],
      default: 'none',
    },
    {
      name: 'tasks',
      type: 'select',
      prompt:
        'Background work (django = django.tasks on a DB queue; celery = Celery + Redis; celery-beat adds a scheduler)',
      choices: [...TASK_CHOICES],
      default: 'none',
    },
    // Hidden aliases of `tasks` — never prompted; see tasksChoice().
    { name: 'celery', type: 'boolean', hidden: true, default: false },
    { name: 'celeryBeat', type: 'boolean', hidden: true, default: false },
    {
      name: 'iac',
      type: 'select',
      prompt:
        'Infrastructure-as-Code (Terraform, AWS ECS Fargate; aws-ecs implies --database postgres)',
      choices: ['none', 'aws-ecs'],
      default: 'none',
    },
    {
      name: 'ci',
      type: 'select',
      prompt: 'CI/CD pull-request pipeline (lint, backend checks, tests)',
      choices: Object.keys(CI_PROVIDERS),
      default: 'none',
    },
  ],

  docs: {
    tagline:
      'React (Vite) frontend with a Django REST Framework backend — optional S3 storage and AWS ECS Fargate IaC.',
    useCases: [
      "A CRUD/admin-heavy web app that benefits from Django's batteries (admin, ORM, auth)",
      'An API that needs auto-generated OpenAPI docs (drf-spectacular) behind a React frontend',
      'S3-compatible file storage (MinIO locally) with a straightforward path to AWS ECS Fargate',
    ],
    technologies: [
      'React 19',
      'Vite',
      'Django 6',
      'Django REST Framework',
      'drf-spectacular',
      'django.tasks',
      'Celery',
    ],
    iac: { provider: 'aws-ecs', flag: '--iac aws-ecs' },
    pages: [
      { file: 'index.md', title: 'Home' },
      { file: 'dude.md', title: 'Working with dude' },
      { file: 'api.md', title: 'Command reference' },
      { file: 'cheatsheet.md', title: 'Cheatsheet' },
      { file: 'mkdocs.md', title: 'Writing docs' },
      { file: 'ci.md', title: 'CI', when: 'withCi' },
      { file: 'deploy.md', title: 'Deploy (AWS ECS)', when: 'withIac' },
    ],
  },

  async scaffold(ctx) {
    const { answers, dest, stackRoot, dudeVersion, stackVersion } = ctx

    const withPostgres = databaseIsPostgres(answers)
    const withS3 = answers.storage === 's3'
    const tasks = tasksChoice(answers)
    const withDjangoTasks = tasks === 'django'
    const withCeleryBeat = tasks === 'celery-beat'
    const withCelery = tasks === 'celery' || withCeleryBeat
    const withRedis = withCelery // django.tasks needs no broker
    const withWorker = withCelery || withDjangoTasks
    const withIac = answers.iac === 'aws-ecs'

    const ci = ciProvider(answers.ci)

    const data: Record<string, unknown> = {
      ...answers,
      tasks,
      withPostgres,
      withS3,
      withCelery,
      withCeleryBeat,
      withDjangoTasks,
      withWorker,
      withRedis,
      withServices: withPostgres || withRedis,
      withCi: ci !== null,
      ciFile: ci?.file ?? '',
      withIac,
      dudeVersion,
      stackVersion,
    }

    const templates = path.join(stackRoot, 'templates')

    // Base template — always rendered. Ships the Django project (custom User,
    // DRF + drf-spectacular, split settings) on SQLite by default.
    await renderTemplateTree({ src: path.join(templates, 'base'), dest, data })

    // Postgres overlay — switches the DATABASE_URL wiring; the Django code is
    // engine-agnostic, so this only adds compose/env plumbing and helpers.
    if (withPostgres) {
      await renderTemplateTree({ src: path.join(templates, 'postgres'), dest, data })
    }

    // S3 overlay — the `files` Django app (uploads via django-storages/boto3)
    // plus a MinIO service in docker-compose for local development.
    if (withS3) {
      await renderTemplateTree({ src: path.join(templates, 's3'), dest, data })
    }

    // Celery overlay — celery app wiring + example task.
    if (withCelery) {
      await renderTemplateTree({ src: path.join(templates, 'celery'), dest, data })
    }

    // Celery Beat overlay — periodic tasks.
    if (withCeleryBeat) {
      await renderTemplateTree({ src: path.join(templates, 'celerybeat'), dest, data })
    }

    // django.tasks overlay — example task + test on the django-tasks-db queue.
    if (withDjangoTasks) {
      await renderTemplateTree({ src: path.join(templates, 'django-tasks'), dest, data })
    }

    // IaC overlay — Terraform for AWS ECS Fargate (ALB, RDS, optional
    // ElastiCache/S3), prod Dockerfiles, the IaC runner and the deploy docs.
    if (withIac) {
      await renderTemplateTree({ src: path.join(templates, 'aws-ecs'), dest, data })
    }

    // CI overlay — a pull-request pipeline for the chosen host, running the local
    // verify loop: dude review, the backend checks and the tests; the dependency
    // update config; `dude security scan`, on pull requests and scheduled; the CI
    // docs page.
    if (ci) {
      await renderTemplateTree({ src: path.join(templates, ci.overlay), dest, data })
    }

    // Generate the typed API client from the openapi.yaml that was just
    // rendered into the destination. This makes `dude api sync` a no-op
    // until the backend routes actually change, and means the frontend
    // openapi/ tree is complete straight after `dude init`.
    const openapiYamlPath = path.join(dest, 'frontend', 'src', 'openapi', 'utils', 'openapi.yaml')
    if (existsSync(openapiYamlPath)) {
      const spec = yaml.parse(readFileSync(openapiYamlPath, 'utf8')) as OpenAPI3
      await generateClientFromSpec(spec, path.join(dest, 'frontend', 'src', 'openapi'), dest)
    }
  },

  hooks: {
    // aws-ecs implies PostgreSQL. Set here, before scaffold() and before dude.json
    // records the answers, so the project, its dude.json and its cheatsheet agree.
    async preInit(ctx) {
      if (ctx.answers.iac === 'aws-ecs' && ctx.answers.database !== 'postgres') {
        ctx.answers.database = 'postgres'
        ctx.logger.info('--iac aws-ecs runs PostgreSQL on RDS: --database postgres enabled, so')
        ctx.logger.info('local development runs the same database as production.')
      }
    },

    async postInit(ctx) {
      const name = String(ctx.answers.projectName ?? 'your-project')
      const withS3 = ctx.answers.storage === 's3'
      const tasks = tasksChoice(ctx.answers)
      const withCelery = tasks === 'celery' || tasks === 'celery-beat'
      const withIac = ctx.answers.iac === 'aws-ecs'

      ctx.logger.info('Project scaffolded. Next steps:')
      ctx.logger.info('')
      ctx.logger.info('  1. Install the dude launcher once (globally), then provision the project:')
      ctx.logger.info('       npm install -g @cubocicloide/dude-launcher')
      ctx.logger.info(`       cd ${name} && pnpm install`)
      ctx.logger.info('     From now on `dude <cmd>` runs this project’s pinned CLI + stack.')
      ctx.logger.info('')
      ctx.logger.info('  2. Start the stack (migrations run automatically on boot):')
      ctx.logger.info('       dude up --build')
      ctx.logger.info('')
      ctx.logger.info('  3. Create an admin account for /admin/ (optional):')
      ctx.logger.info('       dude db superuser')
      ctx.logger.info('')
      if (withCelery) {
        ctx.logger.info('  Celery workers are started automatically by docker compose.')
        ctx.logger.info('  To monitor tasks, open http://localhost:5555 (Flower).')
        ctx.logger.info('')
      }
      if (tasks === 'django') {
        ctx.logger.info('  The task_worker service (manage.py db_worker) runs django.tasks;')
        ctx.logger.info('  follow it with: dude logs --service task_worker')
        if (!databaseIsPostgres(ctx.answers)) {
          ctx.logger.info('  Note: the task queue lives in the database. SQLite plus a concurrent')
          ctx.logger.info('  worker contends for locks — prefer --database postgres beyond a demo.')
        }
        ctx.logger.info('')
      }
      ctx.logger.info('  Endpoints:')
      ctx.logger.info('    Frontend:    http://localhost:5173')
      ctx.logger.info('    Backend:     http://localhost:8000/api/health/')
      ctx.logger.info('    Users:       http://localhost:8000/api/users/')
      ctx.logger.info('    API docs:    http://localhost:8000/api/docs/ (Scalar reference)')
      ctx.logger.info('    Admin:       http://localhost:8000/admin/')
      if (withS3) {
        ctx.logger.info('    Files:       http://localhost:8000/api/files/')
        ctx.logger.info('    MinIO UI:    http://localhost:9001 (minioadmin / minioadmin)')
      }
      if (withIac) {
        ctx.logger.info('')
        ctx.logger.info('  Deploy to AWS ECS Fargate (Terraform) — see iac/README.md:')
        ctx.logger.info('       dude iac login --env dev')
        ctx.logger.info('       dude iac bootstrap --state-bucket-prefix <your-org> --env dev --yes')
        ctx.logger.info('       dude iac init --env dev && dude iac apply --env dev')
        ctx.logger.info('       dude iac ship --env dev && dude iac migrate --env dev')
      }
      const ci = ciProvider(ctx.answers.ci)
      if (ci) {
        ctx.logger.info('')
        ctx.logger.info(`  Pull-request checks: ${ci.file} runs dude review, the backend`)
        ctx.logger.info('  checks and the tests. Commit the pnpm lockfiles, and pin the backend')
        ctx.logger.info('  too (cd backend && uv lock), so CI installs what you tested.')
        ctx.logger.info('  Dependency updates and a security scan come with it, set up once')
        ctx.logger.info('  per docs/docs/ci.md (tokens, schedules, how to run them by hand).')
      }
    },
  },

  rules: [],

  commands: {
    cheatsheet: defineCheatsheetCommand(),
    explain: defineExplainCommand(),
    up: upCommand,
    down: downCommand,
    logs: logsCommand,
    shell: shellCommand,
    lint: lintCommand,
    format: formatCommand,
    review: reviewCommand,
    test: testCommand,
    docs: defineDocsCommand(),
    tutorials: defineTutorialsCommand(),
    security: {
      scan: securityScanCommand,
      accept: securityAcceptCommand,
      verify: securityVerifyCommand,
    },
    api: {
      sync: syncCommand,
      review: apiReviewCommand,
    },
    db: {
      makemigration: makemigrationCommand,
      migrate: migrateCommand,
      rollback: rollbackCommand,
      superuser: superuserCommand,
    },
    iac: iacCommands,
  },
})
