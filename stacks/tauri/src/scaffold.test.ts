import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Project } from '@cubocicloide/dude/testing'

describe.each([
  { name: 'default', flags: ['--yes'] },
  { name: 'sqlite', flags: ['--yes', '--database', 'sqlite'] },
])('tauri scaffold ($name)', ({ flags }) => {
  let project: Project

  beforeAll(() => {
    project = Project.scaffold({ stack: './stacks/tauri', flags, prefix: 'dude-tauri-' })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('keeps pnpm settings in pnpm-workspace.yaml, which pnpm 11+ reads', () => {
    // pnpm 11+ ignores the "pnpm" field of package.json, and fails the install
    // on a build script that pnpm-workspace.yaml neither allows nor denies.
    const pkg = JSON.parse(project.readFile('package.json')) as Record<string, unknown>
    expect('pnpm' in pkg).toBe(false)
    const workspace = project.readFile('pnpm-workspace.yaml')
    expect(workspace).toContain("- '.'")
    expect(workspace).toMatch(/allowBuilds:\n(?:\s+#.*\n)*\s+esbuild: true/)
  })

  it('lets the example project check pass ESLint', () => {
    // The project lives at the root, so ESLint lints `.dude/` too: the example's
    // unused argument is `_root`, which the config's argsIgnorePattern accepts.
    expect(project.readFile('.dude/lint/checks/PRJ/001.ts')).toContain('check(_root: string)')
    expect(project.readFile('eslint.config.js')).toContain("argsIgnorePattern: '^_'")
  })

  it('passes structural lint before dependencies are installed', () => {
    const result = project.run('lint')
    expect(result.status, result.stdout + result.stderr).toBe(0)
  })
})
