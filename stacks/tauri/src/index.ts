import path from 'pathe'
import {
  defineStack,
  renderTemplateTree,
  defineCheatsheetCommand,
  defineDocsCommand,
  defineExplainCommand,
} from '@cubocicloide/dude'
import {
  androidBuildCommand,
  androidDevCommand,
  androidInitCommand,
} from './commands/android/index.js'
import { buildCommand } from './commands/build/index.js'
import { devCommand } from './commands/dev/index.js'
import { doctorCommand } from './commands/doctor/index.js'
import { formatCommand } from './commands/format/index.js'
import { iconCommand } from './commands/icon/index.js'
import { iosBuildCommand, iosDevCommand, iosInitCommand } from './commands/ios/index.js'
import { MOBILE_OVERLAY } from './commands/_mobile.js'
import { lintCommand } from './commands/lint/index.js'
import { reviewCommand } from './commands/review/index.js'
import {
  securityAcceptCommand,
  securityScanCommand,
  securityVerifyCommand,
} from './commands/security/index.js'
import { testCommand } from './commands/test/index.js'

// The pull-request pipeline `dude init --ci <provider>` scaffolds: the overlay
// that renders it and the file it lands in. `none` scaffolds nothing.
const CI_PROVIDERS: Record<string, { overlay: string; file: string } | null> = {
  none: null,
  github: { overlay: 'ci-github', file: '.github/workflows/pull-request.yml' },
  gitlab: { overlay: 'ci-gitlab', file: '.gitlab-ci.yml' },
  bitbucket: { overlay: 'ci-bitbucket', file: 'bitbucket-pipelines.yml' },
}

/** Whether `--mobile` asks for the Android and iOS side: the skill, the docs, the tables. */
function mobileChoice(answer: unknown): boolean {
  const name = String(answer ?? 'yes')
  if (name !== 'yes' && name !== 'no') {
    throw new Error(`Unknown value "${name}" for --mobile: choose yes or no.`)
  }
  return name === 'yes'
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
  name: 'tauri',
  version: '0.1.0',
  minDudeVersion: '0.1.0',
  description: 'A Tauri 2 desktop app — React + Ant Design frontend, Rust backend.',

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
      prompt: 'Local database',
      choices: ['none', 'sqlite'],
      default: 'none',
    },
    {
      name: 'mobile',
      type: 'select',
      prompt: 'Android and iOS too? (either can be added later)',
      choices: ['yes', 'no'],
      default: 'yes',
    },
    {
      name: 'ci',
      type: 'select',
      prompt: 'CI/CD pull-request pipeline (lint, tests, build)',
      choices: Object.keys(CI_PROVIDERS),
      default: 'none',
    },
  ],

  docs: {
    tagline:
      'A Tauri 2 desktop app — React + Ant Design frontend, Rust backend, with optional iOS/Android targets.',
    useCases: [
      'A cross-platform desktop app (macOS/Windows/Linux) with a native feel and small binaries',
      'The same codebase extended to iOS and Android',
      'A React + Ant Design UI backed by a Rust core for performance-sensitive logic',
    ],
    technologies: ['Tauri 2', 'React 19', 'Ant Design', 'Rust'],
    // No cloud IaC target — Tauri ships desktop/mobile binaries, not a server.
    pages: [
      { file: 'index.md', title: 'Home' },
      { file: 'architecture.md', title: 'Architecture' },
      { file: 'mobile.md', title: 'Mobile (iOS/Android)', when: 'withMobile' },
      { file: 'distribute.md', title: 'Distributing' },
      { file: 'ci.md', title: 'CI', when: 'withCi' },
      { file: 'dude.md', title: 'Working with dude' },
      { file: 'api.md', title: 'Command reference' },
      { file: 'cheatsheet.md', title: 'Cheatsheet' },
      { file: 'mkdocs.md', title: 'Writing docs' },
    ],
  },

  async scaffold(ctx) {
    const { answers, dest, stackRoot, dudeVersion, stackVersion } = ctx

    const withSqlite = answers.database === 'sqlite'
    const withMobile = mobileChoice(answers.mobile)
    const ci = ciProvider(answers.ci)

    // Bundle identifier segments must be alphanumeric on every platform we
    // target: Android package names forbid dashes, Apple bundle IDs forbid
    // underscores. Strip anything else from the project name.
    const safeName = String(answers.projectName ?? 'app').replace(/[^a-zA-Z0-9]/g, '')
    const bundleIdentifier = `com.${safeName || 'app'}.app`

    const data: Record<string, unknown> = {
      ...answers,
      withSqlite,
      withMobile,
      withCi: ci !== null,
      ciFile: ci?.file ?? '',
      bundleIdentifier,
      dudeVersion,
      stackVersion,
    }

    const templates = path.join(stackRoot, 'templates')

    // Base overlay — always applied. Conditional bits inside base `.hbs`
    // files are guarded with {{#if withSqlite}} and {{#if withMobile}}.
    await renderTemplateTree({ src: path.join(templates, 'base'), dest, data })
    // SQLite overlay — adds the notes domain (Rust commands + ipc + page).
    if (withSqlite) {
      await renderTemplateTree({ src: path.join(templates, 'sqlite'), dest, data })
    }
    // Mobile overlay — the release skill and the docs page. `dude android|ios init`
    // copies the same files into a project scaffolded without it.
    if (withMobile) {
      await renderTemplateTree({ src: path.join(templates, MOBILE_OVERLAY), dest, data })
    }
    // CI overlay — a pull-request pipeline for the chosen host, running the local
    // verify loop: dude review, the tests, a build of the app; the dependency
    // update config; `dude security scan`, on pull requests and scheduled; the CI
    // docs page.
    if (ci) {
      await renderTemplateTree({ src: path.join(templates, ci.overlay), dest, data })
    }
  },

  hooks: {
    async postInit(ctx) {
      const name = String(ctx.answers.projectName ?? 'your-project')
      const { logger } = ctx
      logger.info('')
      logger.info('Next steps:')
      logger.info(`  1. cd ${name}`)
      logger.info('  2. pnpm install')
      logger.info('  3. dude doctor   # verify Rust + platform prerequisites')
      logger.info('  4. dude dev      # run the desktop app with hot-reload')
      logger.info('')
      logger.info('Useful commands: dude lint · dude test · dude build · dude docs · dude help')
      const ci = ciProvider(ctx.answers.ci)
      if (ci) {
        logger.info('')
        logger.info(`Pull-request checks: ${ci.file} runs dude review, the tests and a build.`)
        logger.info(
          'Commit pnpm-lock.yaml and src-tauri/Cargo.lock, so CI installs what you tested.',
        )
        logger.info('Dependency updates and a security scan come with it, set up once')
        logger.info('per docs/docs/ci.md (tokens, schedules, how to run them by hand).')
      }
    },
  },

  rules: [],

  commands: {
    cheatsheet: defineCheatsheetCommand(),
    explain: defineExplainCommand(),
    dev: devCommand,
    build: buildCommand,
    doctor: doctorCommand,
    icon: iconCommand,
    lint: lintCommand,
    format: formatCommand,
    review: reviewCommand,
    test: testCommand,
    docs: defineDocsCommand(),
    android: {
      init: androidInitCommand,
      dev: androidDevCommand,
      build: androidBuildCommand,
    },
    ios: {
      init: iosInitCommand,
      dev: iosDevCommand,
      build: iosBuildCommand,
    },
    security: {
      scan: securityScanCommand,
      accept: securityAcceptCommand,
      verify: securityVerifyCommand,
    },
  },
})
