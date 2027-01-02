/**
 * The `mobile` init option: a desktop-only project says nothing about Android and iOS
 * beyond how to add them, and a platform can still be added later.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Project } from '@cubocicloide/dude/testing'
import { addMobileFiles, isDesktopOnly } from './commands/_mobile.js'

const STACK = './stacks/tauri'
const STACK_ROOT = path.resolve(import.meta.dirname, '..')
const MOBILE_FILES = ['docs/docs/mobile.md', '.claude/skills/release-mobile/SKILL.md']

/**
 * Where a desktop-only project may name mobile: how to add it, the code that makes that
 * possible (BE012 and what explains it), and the plugins that are desktop only.
 */
const MAY_NAME_MOBILE = [
  '.claude/agents/issue-fixer.md',
  '.claude/rules/BE/002.md',
  '.claude/rules/BE/009.md',
  '.claude/rules/BE/012.md',
  '.claude/skills/add-plugin/SKILL.md',
  '.claude/skills/create/SKILL.md',
  'CLAUDE.md',
  'docs/docs/architecture.md',
  'dude.json',
  'src-tauri/src/lib.rs',
  'src-tauri/src/main.rs',
  'vite.config.ts',
]

function textFiles(root: string): string[] {
  return readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && !/\.(png|ico|icns)$/.test(e.name))
    .map((e) => path.relative(root, path.join(e.parentPath, e.name)).replaceAll('\\', '/'))
}

describe('mobile: yes (the default)', () => {
  let project: Project

  beforeAll(() => {
    project = Project.scaffold({ stack: STACK, prefix: 'dude-tauri-mobile-', flags: ['--yes'] })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('scaffolds the skill, the docs and the tables', () => {
    for (const file of MOBILE_FILES) expect(project.exists(file), file).toBe(true)
    expect(project.readFile('docs/mkdocs.yml')).toContain('mobile.md')
    for (const file of ['CLAUDE.md', 'README.md']) {
      expect(project.readFile(file), file).toContain('| `dude android init`')
    }
    expect(project.readFile('src/utils/constants.tsx')).toContain('dude android dev')
    expect(isDesktopOnly(project.dir)).toBe(false)
  })
})

describe('mobile: no', () => {
  let project: Project

  beforeAll(() => {
    project = Project.scaffold({
      stack: STACK,
      prefix: 'dude-tauri-desktop-',
      flags: ['--yes', '--mobile', 'no', '--database', 'sqlite', '--ci', 'github'],
    })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('names mobile nowhere but in how to add it', () => {
    const naming = textFiles(project.dir).filter((file) =>
      /mobile|android|\bios\b/i.test(readFileSync(path.join(project.dir, file), 'utf8')),
    )
    expect(naming.filter((file) => !MAY_NAME_MOBILE.includes(file))).toEqual([])
    expect(project.readFile('CLAUDE.md')).toContain('dude android init')
    expect(project.readFile('CLAUDE.md')).not.toContain('dude android build')
  })

  it('passes structural lint', () => {
    const result = project.run('lint')
    expect(result.status, result.stdout + result.stderr).toBe(0)
  })

  it('offers the commands that add a platform, and not those that need one', () => {
    const { catalog } = JSON.parse(project.run('cheatsheet', '--format', 'json').stdout) as {
      catalog: { groups: { name: string; subcommands: { name: string }[] }[] }
    }
    const offered = (group: string) =>
      catalog.groups.find((g) => g.name === group)?.subcommands.map((s) => s.name)
    expect(offered('android')).toEqual(['init'])
    // `dude ios` is for macOS only.
    expect(offered('ios') ?? ['init']).toEqual(['init'])
  })

  it('gets the mobile files when a platform is added, and keeps its own', () => {
    expect(isDesktopOnly(project.dir)).toBe(true)
    mkdirSync(path.join(project.dir, 'src-tauri/gen/android'), { recursive: true })
    writeFileSync(path.join(project.dir, 'docs/docs/mobile.md'), 'ours')
    expect(isDesktopOnly(project.dir)).toBe(false)
    addMobileFiles(project.dir, STACK_ROOT)
    for (const file of MOBILE_FILES) expect(project.exists(file), file).toBe(true)
    expect(project.readFile('docs/docs/mobile.md')).toBe('ours')
  })
})

describe('mobile: anything else', () => {
  it('fails `dude init` and names the choices', () => {
    expect(() =>
      Project.scaffold({
        stack: STACK,
        prefix: 'dude-tauri-mobile-bad-',
        flags: ['--yes', '--mobile', 'android'],
      }),
    ).toThrow(/Unknown value "android" for --mobile: choose yes or no/)
  }, 60_000)
})
