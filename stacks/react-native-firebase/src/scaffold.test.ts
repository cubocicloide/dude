import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { Project } from '@cubocicloide/dude/testing'

let project: Project

describe('react-native-firebase scaffold', () => {
  beforeAll(() => {
    project = Project.scaffold({
      stack: './stacks/react-native-firebase',
      prefix: 'dude-react-native-firebase-',
    })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('renders the universal Expo and Firebase application', () => {
    for (const file of [
      'app/_layout.tsx',
      'app/(auth)/sign-in.tsx',
      'app/(auth)/sign-up.tsx',
      'app/(app)/index.tsx',
      'src/config/env.ts',
      'src/lib/firebase/auth.ts',
      'src/features/notes/repository.ts',
      'firebase.json',
      'firestore.rules',
      'eas.json',
      '.env.example',
      '.prettierrc.json',
      'pnpm-workspace.yaml',
      'assets/icon.png',
      'assets/splash.png',
      // `dude security`: the baseline, trivy's ignore file and the agent surface
      // that ships with a security command group.
      'security/baseline.json',
      'security/.trivyignore.yaml',
      '.claude/agents/security-fixer.md',
      '.claude/skills/security-scan/SKILL.md',
      '.claude/skills/verify-security-fixes/SKILL.md',
      '.claude/skills/create-jira-issue/SKILL.md',
    ]) {
      expect(project.exists(file), `expected ${file}`).toBe(true)
    }

    const pkg = JSON.parse(project.readFile('package.json')) as {
      dependencies: Record<string, string>
      devDependencies: Record<string, string>
      engines: { node: string }
    }
    expect(pkg.dependencies.expo).toMatch(/^~58\./)
    expect(pkg.dependencies['react-native']).toMatch(/^0\.88\./)
    // Pinned so pnpm does not install a newer one as a peer of react-native-worklets:
    // it must move with react-native.
    expect(pkg.devDependencies['@react-native/metro-config']).toBe(pkg.dependencies['react-native'])
    expect(pkg.dependencies.firebase).toMatch(/^\^13\./)
    // Version 6 declares `firebase ^13` as its peer: the two move together.
    expect(pkg.devDependencies['@firebase/rules-unit-testing']).toMatch(/^\^6\./)
    // Firebase 13 (>=24.12.0) and React Native 0.88 (^22.13 || ^24.3 || >=26) together.
    expect(pkg.engines.node).toBe('^24.12.0 || >=26.0.0')
    // eslint-config-expo 58 pulls eslint-plugin-react 7.37, which calls
    // context.getFilename(), gone in ESLint 10: lint crashes on 10.
    expect(pkg.devDependencies.eslint).toMatch(/^\^9\./)
    // typescript-eslint 8 (through eslint-config-expo) declares typescript <6.1.
    expect(pkg.devDependencies.typescript).toMatch(/^~6\.0\./)
    expect('pnpm' in pkg).toBe(false)
    const workspace = project.readFile('pnpm-workspace.yaml')
    expect(workspace).toContain('allowBuilds:')
    expect(workspace).not.toContain('esbuild')
    // The two HIGH advisories in build and test tooling (plist, parse5).
    expect(workspace).toContain("'simple-plist>plist': ^5.0.1")
    expect(workspace).toContain("'parse5@7': ^8.1.1")
  })

  it('passes structural lint before dependencies are installed', () => {
    const result = project.run('lint')
    expect(result.status, result.stdout + result.stderr).toBe(0)
    expect(result.stdout).toContain('No issues found.')
  })

  it('discovers the stack command surface', () => {
    const rootHelp = project.run('help', '--format', 'json')
    expect(rootHelp.status).toBe(0)
    const catalog = JSON.parse(rootHelp.stdout) as {
      commands: Array<{ name: string }>
      groups: Array<{ name: string; subcommands: Array<{ name: string }> }>
    }
    const commands = catalog.commands.map((command) => command.name)
    for (const command of ['build', 'dev', 'doctor', 'firebase', 'format', 'review', 'test']) {
      if (command !== 'firebase') expect(commands).toContain(command)
    }

    const firebase = catalog.groups.find((group) => group.name === 'firebase')
    expect(firebase?.subcommands.map((command) => command.name)).toEqual(['emulators', 'deploy'])
  })

  it('reports representative React Native and Firebase mutations', () => {
    project.remove('src/config/env.ts')
    let result = project.run('lint')
    expect(result.status).toBe(1)
    expect(result.stdout + result.stderr).toContain('RN001')
    project.restore('src/config/env.ts')

    project.write(
      'firestore.rules',
      "rules_version = '2'; service cloud.firestore { match /databases/{database}/documents { match /{document=**} { allow read, write: if true; } } }",
    )
    result = project.run('lint')
    expect(result.status).toBe(1)
    expect(result.stdout + result.stderr).toContain('FB004')
    project.restore('firestore.rules')
  })

  it('prints an actionable error when a required project CLI is missing', () => {
    const result = project.run('dev', '--platform', 'web')
    expect(result.status).toBe(1)
    expect(result.stderr).toContain('expo is not installed')
    expect(result.stderr).toContain('pnpm install')
  })
})
