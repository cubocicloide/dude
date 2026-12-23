import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Project } from '@cubocicloide/dude/testing'

describe.each([
  { name: 'default', flags: ['--yes'] },
  { name: 'sqlite', flags: ['--yes', '--database', 'sqlite'] },
])('tauri scaffold ($name)', ({ name, flags }) => {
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
    // Vite 8 bundles with Rolldown: no dependency has a build script to allow.
    expect(workspace).not.toMatch(/^allowBuilds:/m)
  })

  it('pins the frontend toolchain and Ant Design on the current majors', () => {
    const pkg = JSON.parse(project.readFile('package.json')) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
    }
    expect(pkg.dependencies.antd).toMatch(/^\^6\./)
    expect(pkg.dependencies['@ant-design/icons']).toMatch(/^\^6\./)
    expect(pkg.devDependencies.vite).toMatch(/^\^8\./)
    expect(pkg.devDependencies['@vitejs/plugin-react']).toMatch(/^\^6\./)
    expect(pkg.devDependencies.eslint).toMatch(/^\^10\./)
    expect(pkg.devDependencies['@eslint/js']).toMatch(/^\^10\./)
    expect(pkg.devDependencies['eslint-plugin-react-hooks']).toMatch(/^\^7\./)
    expect(pkg.devDependencies['eslint-plugin-react-refresh']).toMatch(/^\^0\.5\./)
    expect(pkg.devDependencies.globals).toMatch(/^\^17\./)
    // typescript-eslint 8 declares typescript >=4.8.4 <6.1.0: stay on 6.0.
    expect(pkg.devDependencies.typescript).toMatch(/^~6\.0\./)
    expect(pkg.devDependencies['typescript-eslint']).toMatch(/^\^8\.77\./)
    // TypeScript 6 deprecates baseUrl; `paths` resolve from the tsconfig.
    expect(project.readFile('tsconfig.json')).not.toContain('baseUrl')
  })

  it('declares the Rust edition and minimum rustc that dude doctor checks', () => {
    const cargo = project.readFile('src-tauri/Cargo.toml')
    // Edition 2024 resolves dependencies against rust-version (resolver 3).
    expect(cargo).toContain('edition = "2024"')
    // Tauri 2.13 and wry 0.58 need rustc 1.92.
    expect(cargo).toMatch(/^rust-version = "1\.92"$/m)
    if (name === 'sqlite') {
      expect(cargo).toContain('rusqlite = { version = "0.44", features = ["bundled"] }')
    } else {
      expect(cargo).not.toContain('rusqlite')
    }
  })

  it('lets the example project check pass ESLint', () => {
    // The project lives at the root, so ESLint lints `.dude/` too: the example's
    // unused argument is `_root`, which the config's argsIgnorePattern accepts.
    expect(project.readFile('.dude/lint/checks/PRJ/001.ts')).toContain('check(_root: string)')
    expect(project.readFile('eslint.config.js')).toContain("argsIgnorePattern: '^_'")
  })

  it('ships the security baseline, trivy ignore file and the security agent surface', () => {
    for (const file of [
      'security/baseline.json',
      'security/.trivyignore.yaml',
      '.claude/agents/security-fixer.md',
      '.claude/skills/security-scan/SKILL.md',
      '.claude/skills/verify-security-fixes/SKILL.md',
      '.claude/skills/create-jira-issue/SKILL.md',
    ]) {
      expect(project.exists(file), `expected ${file}`).toBe(true)
    }
    const baseline = JSON.parse(project.readFile('security/baseline.json')) as {
      entries: Record<string, unknown>
    }
    expect(baseline.entries).toEqual({})
  })

  it('passes structural lint before dependencies are installed', () => {
    const result = project.run('lint')
    expect(result.status, result.stdout + result.stderr).toBe(0)
  })
})
