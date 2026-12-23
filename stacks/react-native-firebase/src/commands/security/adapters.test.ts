import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'pathe'
import { describe, expect, it } from 'vitest'
import {
  ALL_ADAPTERS,
  DEFAULT_ADAPTERS,
  SEMGREP_CONFIGS,
  adapterOpts,
  componentOf,
  semgrepAdapter,
  trivyFsAdapter,
} from './adapters'
import { Severity } from './models'

const OPTS = { cachePrefix: 'myproj' }
const ROOT = '/abs/project'
const RUN = '/abs/project/private/sast-reports/run'

describe('adapter registry', () => {
  it('runs semgrep and trivy-fs only: no Python for bandit, no image for trivy-image', () => {
    expect(Object.keys(ALL_ADAPTERS)).toEqual(['semgrep', 'trivy-fs'])
    expect(DEFAULT_ADAPTERS).toEqual(['semgrep', 'trivy-fs'])
  })
})

describe('componentOf', () => {
  it('maps the routes, the application code and the tests', () => {
    expect(componentOf('app/(app)/index.tsx')).toBe('app')
    expect(componentOf('src/features/notes/repository.ts')).toBe('src')
    expect(componentOf('tests/auth-screen.test.tsx')).toBe('tests')
    expect(componentOf('firebase.json')).toBe('repo')
  })
})

describe('semgrep command line', () => {
  it('scans app/ and src/ with the TypeScript, JavaScript and React rulesets', () => {
    const cmd = semgrepAdapter.buildCommand(ROOT, RUN, OPTS)
    for (const cfg of SEMGREP_CONFIGS) expect(cmd).toContain(cfg)
    expect(SEMGREP_CONFIGS).toEqual(
      expect.arrayContaining(['p/security-audit', 'p/typescript', 'p/javascript', 'p/react']),
    )
    expect(cmd.slice(-2)).toEqual(['app', 'src'])
    expect(cmd).toContain('/src/private/sast-reports/run/semgrep.json')
  })

  it('excludes node_modules and private', () => {
    const cmd = semgrepAdapter.buildCommand(ROOT, RUN, OPTS)
    const excluded = cmd.flatMap((arg, i) => (cmd[i - 1] === '--exclude' ? [arg] : []))
    expect(excluded).toEqual(expect.arrayContaining(['node_modules', 'private']))
  })
})

describe('trivy-fs command line', () => {
  it('includes devDependencies, which trivy leaves out of a pnpm lockfile by default', () => {
    expect(trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)).toContain('--include-dev-deps')
  })

  it('skips node_modules, private and the directories Expo generates', () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    expect(cmd[cmd.indexOf('--skip-dirs') + 1]?.split(',')).toEqual(
      expect.arrayContaining(['node_modules', 'private', '.expo', 'dist', 'android', 'ios']),
    )
  })

  it('passes --ignorefile only when the project ships one', () => {
    // ROOT is a fixture path with no security/.trivyignore.yaml on disk.
    expect(trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)).not.toContain('--ignorefile')

    const root = mkdtempSync(path.join(tmpdir(), 'dude-trivyignore-'))
    try {
      mkdirSync(path.join(root, 'security'))
      writeFileSync(path.join(root, 'security', '.trivyignore.yaml'), 'vulnerabilities: []\n')
      const cmd = trivyFsAdapter.buildCommand(root, path.join(root, 'run'), OPTS)
      expect(cmd[cmd.indexOf('--ignorefile') + 1]).toBe('security/.trivyignore.yaml')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  describe('scanner cache', () => {
    it('is a named volume by default', () => {
      expect(trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)).toContain(
        'myproj-trivy-cache:/root/.cache/',
      )
    })

    it('is a subdirectory of cacheDir when it is set, and no named volume is used', () => {
      const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, {
        ...OPTS,
        cacheDir: `${ROOT}/private/security-cache`,
      })
      expect(cmd).toContain(`${ROOT}/private/security-cache/trivy:/root/.cache/`)
      expect(cmd.join(' ')).not.toContain('myproj-trivy-cache')
    })

    it('adapterOpts reads DUDE_SECURITY_CACHE_DIR, relative to the project', () => {
      expect(adapterOpts(ROOT, {})).toEqual({ cachePrefix: 'project' })
      expect(adapterOpts(ROOT, { DUDE_SECURITY_CACHE_DIR: 'private/security-cache' })).toEqual({
        cachePrefix: 'project',
        cacheDir: `${ROOT}/private/security-cache`,
      })
      expect(adapterOpts(ROOT, { DUDE_SECURITY_CACHE_DIR: '/cache' }).cacheDir).toBe('/cache')
    })
  })
})

describe('trivyFsAdapter.parse', () => {
  // The vulnerability is trimmed from a real trivy 0.77.0 report on a scaffold's
  // pnpm-lock.yaml; the secret shows a finding in the app's own code.
  it('parses lockfile vulnerabilities and secrets, with their components', () => {
    const findings = trivyFsAdapter.parse({
      SchemaVersion: 2,
      Results: [
        {
          Target: 'pnpm-lock.yaml',
          Class: 'lang-pkgs',
          Type: 'pnpm',
          Vulnerabilities: [
            {
              VulnerabilityID: 'CVE-2026-133245',
              PkgName: 'parse5',
              InstalledVersion: '7.3.0',
              FixedVersion: '8.1.1',
              Severity: 'HIGH',
              Title: 'parse5: parse5: Denial of Service via malformed Unicode surrogate input',
              PrimaryURL: 'https://avd.aquasec.com/nvd/cve-2026-133245',
            },
          ],
        },
        {
          Target: 'src/config/env.ts',
          Class: 'secret',
          Secrets: [
            {
              RuleID: 'gcp-service-account',
              Category: 'Google',
              Severity: 'CRITICAL',
              Title: 'Google (GCP) Service-account',
              StartLine: 4,
              Match: '"type": "service_account"',
            },
          ],
        },
      ],
    })

    expect(findings.map((f) => f.ruleId)).toEqual(['CVE-2026-133245', 'gcp-service-account'])
    expect(findings[0]).toMatchObject({
      tool: 'trivy-fs',
      severity: Severity.HIGH,
      file: 'pnpm-lock.yaml',
      component: 'deps',
      title: 'CVE-2026-133245 in parse5 7.3.0',
      extra: { package: 'parse5', installed_version: '7.3.0', fixed_version: '8.1.1' },
    })
    expect(findings[1]).toMatchObject({
      severity: Severity.CRITICAL,
      file: 'src/config/env.ts',
      line: 4,
      component: 'src',
    })
  })
})

describe('semgrepAdapter.parse', () => {
  it('maps severities and takes the title from the rule shortlink', () => {
    const findings = semgrepAdapter.parse({
      results: [
        {
          check_id: 'typescript.react.security.audit.react-dangerouslysetinnerhtml',
          path: 'src/features/notes/NoteView.tsx',
          start: { line: 9 },
          extra: {
            severity: 'WARNING',
            message: 'Detected dangerouslySetInnerHTML with a non-constant value.',
            metadata: {
              shortlink: 'https://sg.run/rAx6',
              cwe: ['CWE-79'],
              owasp: ['A03:2021 - Injection'],
              category: 'security',
            },
          },
        },
      ],
    })

    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({
      tool: 'semgrep',
      severity: Severity.MEDIUM,
      title: 'rAx6',
      file: 'src/features/notes/NoteView.tsx',
      line: 9,
      component: 'src',
      extra: { cwe: 'CWE-79', category: 'security' },
    })
  })
})
