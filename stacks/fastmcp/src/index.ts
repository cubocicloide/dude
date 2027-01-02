import path from 'pathe'
import {
  defineStack,
  renderTemplateTree,
  defineCheatsheetCommand,
  defineDocsCommand,
  defineExplainCommand,
} from '@cubocicloide/dude'
import { downCommand } from './commands/down/index.js'
import { formatCommand } from './commands/format/index.js'
import { iacCommands } from './commands/iac/index.js'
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

export default defineStack({
  name: 'fastmcp',
  version: '0.1.0',
  minDudeVersion: '0.1.0',
  description: 'A FastMCP (Python) server — modular monolith of MCP feature sub-servers.',

  variables: [
    {
      name: 'projectName',
      type: 'string',
      prompt: 'Project name',
      pattern: '^[a-z][a-z0-9-]*$',
      default: 'my-mcp',
    },
    {
      name: 'iac',
      type: 'select',
      prompt: 'Infrastructure-as-Code (Terraform, AWS ECS Fargate)',
      choices: ['none', 'aws-ecs'],
      default: 'none',
    },
    {
      name: 'ci',
      type: 'select',
      prompt: 'CI/CD pull-request pipeline (lint, type checks, tests)',
      choices: Object.keys(CI_PROVIDERS),
      default: 'none',
    },
  ],

  docs: {
    tagline:
      'A FastMCP (Python) server — modular MCP feature sub-servers, with optional AWS ECS Fargate IaC.',
    useCases: [
      'An MCP server exposing tools/resources to LLM clients over a typed Python API',
      'A modular monolith of MCP feature sub-servers that can grow independently',
      'A lightweight service that ships to AWS ECS Fargate without a Kubernetes footprint',
    ],
    technologies: ['FastMCP', 'Python', 'Pydantic'],
    iac: { provider: 'aws-ecs', flag: '--iac aws-ecs' },
    pages: [
      { file: 'index.md', title: 'Home' },
      { file: 'dude.md', title: 'Working with dude' },
      { file: 'connect.md', title: 'Connecting a client' },
      { file: 'architecture.md', title: 'Architecture' },
      { file: 'ci.md', title: 'CI', when: 'withCi' },
      { file: 'deploy.md', title: 'Deploy (AWS ECS)', when: 'withIac' },
      { file: 'api.md', title: 'Command reference' },
      { file: 'cheatsheet.md', title: 'Cheatsheet' },
      { file: 'mkdocs.md', title: 'Writing docs' },
    ],
  },

  async scaffold(ctx) {
    const { answers, dest, stackRoot, dudeVersion, stackVersion } = ctx

    const withIac = answers.iac === 'aws-ecs'
    const ci = ciProvider(answers.ci)

    const data: Record<string, unknown> = {
      ...answers,
      withIac,
      withCi: ci !== null,
      ciFile: ci?.file ?? '',
      dudeVersion,
      stackVersion,
    }

    const templates = path.join(stackRoot, 'templates')

    // Base template — always rendered. The stack ships a single Python service,
    // so the conditional overlays are the IaC one and the CI one.
    await renderTemplateTree({ src: path.join(templates, 'base'), dest, data })

    // IaC overlay — Terraform for ECS Fargate + ALB, the production Dockerfile,
    // the IaC runner and the deploy docs page.
    if (withIac) {
      await renderTemplateTree({ src: path.join(templates, 'aws-ecs'), dest, data })
    }

    // CI overlay — a pull-request pipeline for the chosen host, running the local
    // verify loop: dude lint, ruff, mypy and pytest; the dependency update config;
    // `dude security scan`, on pull requests and scheduled; the CI docs page.
    if (ci) {
      await renderTemplateTree({ src: path.join(templates, ci.overlay), dest, data })
    }
  },

  hooks: {
    async postInit(ctx) {
      const name = String(ctx.answers.projectName ?? 'your-project')
      const withIac = ctx.answers.iac === 'aws-ecs'

      ctx.logger.info('Project scaffolded. Next steps:')
      ctx.logger.info('')
      ctx.logger.info('  1. Install the dude launcher once (globally), then provision the project:')
      ctx.logger.info('       npm install -g @cubocicloide/dude-launcher')
      ctx.logger.info(`       cd ${name} && pnpm install`)
      ctx.logger.info('     From now on `dude <cmd>` runs this project’s pinned CLI + stack.')
      ctx.logger.info('')
      ctx.logger.info('  2. Start the server (streamable HTTP):')
      ctx.logger.info('       dude up --build')
      ctx.logger.info('')
      ctx.logger.info('  3. Explore it with the MCP Inspector (dev profile):')
      ctx.logger.info('       docker compose --profile dev up --build')
      ctx.logger.info('       # open http://localhost:6274 → Streamable HTTP → http://fastmcp:8000/mcp/')
      ctx.logger.info('')
      ctx.logger.info('  Endpoints:')
      ctx.logger.info('    MCP server: http://localhost:8000/mcp/')
      if (withIac) {
        ctx.logger.info('')
        ctx.logger.info('  Deploy to AWS ECS Fargate (Terraform) — see iac/README.md:')
        ctx.logger.info('       dude iac login --env dev')
        ctx.logger.info('       dude iac bootstrap --state-bucket-prefix <your-org> --env dev --yes')
        ctx.logger.info('       dude iac init --env dev && dude iac apply --env dev')
        ctx.logger.info('       dude iac ship --env dev')
      }
      const ci = ciProvider(ctx.answers.ci)
      if (ci) {
        ctx.logger.info('')
        ctx.logger.info(`  Pull-request checks: ${ci.file} runs dude lint, ruff, mypy`)
        ctx.logger.info('  and pytest. Pin the dependencies (cd fastmcp && uv lock) and commit')
        ctx.logger.info('  uv.lock and pnpm-lock.yaml, so CI installs what you tested.')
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
    security: {
      scan: securityScanCommand,
      accept: securityAcceptCommand,
      verify: securityVerifyCommand,
    },
    iac: iacCommands,
  },
})
