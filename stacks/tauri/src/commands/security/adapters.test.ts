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
  it('maps the Rust backend and the React frontend', () => {
    expect(componentOf('src-tauri/src/commands/notes.rs')).toBe('rust')
    expect(componentOf('src-tauri/tauri.conf.json')).toBe('rust')
    expect(componentOf('src/pages/Notes/index.tsx')).toBe('frontend')
    expect(componentOf('vite.config.ts')).toBe('repo')
  })
})

describe('semgrep command line', () => {
  it('scans src/ and src-tauri/src/ with the TypeScript, React and Rust rulesets', () => {
    const cmd = semgrepAdapter.buildCommand(ROOT, RUN, OPTS)
    for (const cfg of SEMGREP_CONFIGS) expect(cmd).toContain(cfg)
    expect(SEMGREP_CONFIGS).toEqual(
      expect.arrayContaining([
        'p/security-audit',
        'p/typescript',
        'p/javascript',
        'p/react',
        'p/rust',
      ]),
    )
    expect(cmd.slice(-2)).toEqual(['src', 'src-tauri/src'])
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

  it('skips node_modules, private and the build output of Vite, Cargo and the mobile targets', () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    expect(cmd[cmd.indexOf('--skip-dirs') + 1]?.split(',')).toEqual(
      expect.arrayContaining([
        'node_modules',
        'private',
        'dist',
        'src-tauri/target',
        'src-tauri/gen',
      ]),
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
  // In the shape of a trivy 0.77.0 report; the values are illustrative. One
  // vulnerability per lockfile, and a secret in the app's own Rust code.
  it('parses both lockfiles and secrets, with their components', () => {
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
          Target: 'src-tauri/Cargo.lock',
          Class: 'lang-pkgs',
          Type: 'cargo',
          Vulnerabilities: [
            {
              VulnerabilityID: 'CVE-2024-32650',
              PkgName: 'rustls',
              InstalledVersion: '0.23.4',
              FixedVersion: '0.23.5',
              Severity: 'HIGH',
              Title: 'rustls: infinite loop with proper client input',
              PrimaryURL: 'https://avd.aquasec.com/nvd/cve-2024-32650',
            },
          ],
        },
        {
          Target: 'src-tauri/src/lib.rs',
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

    expect(findings.map((f) => f.ruleId)).toEqual([
      'CVE-2026-133245',
      'CVE-2024-32650',
      'gcp-service-account',
    ])
    expect(findings[0]).toMatchObject({
      tool: 'trivy-fs',
      severity: Severity.HIGH,
      file: 'pnpm-lock.yaml',
      component: 'deps',
      title: 'CVE-2026-133245 in parse5 7.3.0',
      extra: { package: 'parse5', installed_version: '7.3.0', fixed_version: '8.1.1' },
    })
    expect(findings[1]).toMatchObject({
      file: 'src-tauri/Cargo.lock',
      component: 'deps',
      title: 'CVE-2024-32650 in rustls 0.23.4',
    })
    expect(findings[2]).toMatchObject({
      severity: Severity.CRITICAL,
      file: 'src-tauri/src/lib.rs',
      line: 4,
      component: 'rust',
    })
  })
})

describe('semgrepAdapter.parse', () => {
  it('maps severities and takes the title from the rule shortlink', () => {
    const findings = semgrepAdapter.parse({
      results: [
        {
          check_id: 'typescript.react.security.audit.react-dangerouslysetinnerhtml',
          path: 'src/pages/Notes/index.tsx',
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
      file: 'src/pages/Notes/index.tsx',
      line: 9,
      component: 'frontend',
      extra: { cwe: 'CWE-79', category: 'security' },
    })
  })
})
