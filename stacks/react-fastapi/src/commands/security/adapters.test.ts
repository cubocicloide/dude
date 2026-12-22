import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'pathe'
import { describe, it, expect, afterEach } from 'vitest'
import {
  BANDIT_EXCLUDE,
  adapterOpts,
  banditAdapter,
  composeImage,
  semgrepAdapter,
  trivyFsAdapter,
  trivyImageAdapter,
  ALL_ADAPTERS,
  DEFAULT_ADAPTERS,
} from './adapters'
import { Severity } from './models'

const OPTS = { cachePrefix: 'myproj' }

describe('adapter registry', () => {
  it('ALL_ADAPTERS maps names to adapters with matching .name', () => {
    for (const [key, adapter] of Object.entries(ALL_ADAPTERS)) {
      expect(adapter.name).toBe(key)
    }
  })

  it('DEFAULT_ADAPTERS are all present in the registry', () => {
    for (const name of DEFAULT_ADAPTERS) {
      expect(ALL_ADAPTERS).toHaveProperty(name)
    }
  })
})

describe('banditAdapter.parse', () => {
  it('returns [] for non-object / missing results', () => {
    expect(banditAdapter.parse(null)).toEqual([])
    expect(banditAdapter.parse({})).toEqual([])
    expect(banditAdapter.parse({ results: 'nope' })).toEqual([])
  })

  it('maps a bandit result into a Finding', () => {
    const findings = banditAdapter.parse({
      results: [
        {
          filename: './backend/app/main.py',
          issue_severity: 'HIGH',
          issue_confidence: 'MEDIUM',
          test_id: 'B101',
          test_name: 'assert_used',
          issue_text: 'Use of assert detected.',
          line_number: 42,
          issue_cwe: { id: 703 },
          more_info: 'https://example.com',
        },
      ],
    })
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({
      tool: 'bandit',
      ruleId: 'B101',
      severity: Severity.HIGH,
      title: 'assert_used',
      file: 'backend/app/main.py', // leading ./ stripped
      line: 42,
      component: 'backend',
    })
    expect(findings[0]!.extra).toMatchObject({ confidence: 'MEDIUM', cwe: '703' })
  })

  it('classifies non-backend files as repo component', () => {
    const findings = banditAdapter.parse({
      results: [{ filename: 'scripts/tool.py', issue_severity: 'LOW', test_id: 'B102' }],
    })
    expect(findings[0]!.component).toBe('repo')
    expect(findings[0]!.severity).toBe(Severity.LOW)
  })
})

describe('semgrepAdapter.parse', () => {
  it('maps a semgrep result, deriving title from shortlink', () => {
    const findings = semgrepAdapter.parse({
      results: [
        {
          check_id: 'python.lang.security.audit.foo',
          path: 'backend/app/x.py',
          start: { line: 7 },
          extra: {
            severity: 'ERROR',
            message: '  dangerous thing  ',
            metadata: {
              shortlink: 'https://sg.run/abcd',
              cwe: ['CWE-79'],
              owasp: ['A03'],
              category: 'security',
            },
          },
        },
      ],
    })
    expect(findings[0]).toMatchObject({
      tool: 'semgrep',
      severity: Severity.HIGH,
      title: 'abcd',
      message: 'dangerous thing',
      file: 'backend/app/x.py',
      line: 7,
      component: 'backend',
    })
    expect(findings[0]!.extra).toMatchObject({ cwe: 'CWE-79', owasp: 'A03', category: 'security' })
  })

  it('falls back to check_id when no shortlink and maps WARNING→MEDIUM', () => {
    const findings = semgrepAdapter.parse({
      results: [
        {
          check_id: 'my.rule',
          path: 'frontend/src/App.tsx',
          extra: { severity: 'WARNING', metadata: {} },
        },
      ],
    })
    expect(findings[0]!.title).toBe('my.rule')
    expect(findings[0]!.severity).toBe(Severity.MEDIUM)
    expect(findings[0]!.component).toBe('frontend')
  })
})

describe('trivyFsAdapter.parse', () => {
  it('extracts vulnerabilities, misconfigurations, and secrets', () => {
    const findings = trivyFsAdapter.parse({
      Results: [
        {
          Target: 'backend/requirements.txt',
          Vulnerabilities: [
            {
              VulnerabilityID: 'CVE-2024-1',
              PkgName: 'requests',
              InstalledVersion: '2.0.0',
              FixedVersion: '2.0.1',
              Severity: 'CRITICAL',
              Title: 'bad bug',
            },
          ],
        },
        {
          Target: 'Dockerfile',
          Misconfigurations: [
            {
              ID: 'DS002',
              Severity: 'HIGH',
              Title: 'root user',
              Description: 'runs as root',
              CauseMetadata: { StartLine: 3 },
            },
          ],
          Secrets: [
            {
              RuleID: 'aws-key',
              Severity: 'CRITICAL',
              Title: 'AWS key',
              Match: 'AKIA...',
              StartLine: 9,
              Category: 'AWS',
            },
          ],
        },
      ],
    })

    expect(findings).toHaveLength(3)
    const vuln = findings.find((f) => f.ruleId === 'CVE-2024-1')!
    expect(vuln).toMatchObject({ severity: Severity.CRITICAL, component: 'backend', line: 0 })
    expect(vuln.title).toBe('CVE-2024-1 in requests 2.0.0')
    expect(vuln.extra).toMatchObject({ package: 'requests', fixed_version: '2.0.1' })

    const misconfig = findings.find((f) => f.ruleId === 'DS002')!
    expect(misconfig).toMatchObject({ severity: Severity.HIGH, component: 'docker', line: 3 })

    const secret = findings.find((f) => f.ruleId === 'aws-key')!
    expect(secret).toMatchObject({ severity: Severity.CRITICAL, line: 9 })
    expect(secret.extra).toMatchObject({ category: 'AWS' })
  })

  // Trimmed from real trivy 0.77.0 reports: a CVE found in a uv.lock (which 0.52.2
  // never read), and misconfigurations under the IDs 0.77.0 reports.
  it('parses a trivy 0.77.0 report: uv.lock vulnerabilities and the new rule IDs', () => {
    const findings = trivyFsAdapter.parse({
      Results: [
        {
          Target: 'backend/uv.lock',
          Class: 'lang-pkgs',
          Type: 'uv',
          Vulnerabilities: [
            {
              VulnerabilityID: 'CVE-2024-22195',
              PkgName: 'jinja2',
              InstalledVersion: '3.1.2',
              FixedVersion: '3.1.3',
              Severity: 'MEDIUM',
              Title:
                'jinja2: HTML attribute injection when passing user input as keys to xmlattr filter',
              PrimaryURL: 'https://avd.aquasec.com/nvd/cve-2024-22195',
            },
          ],
        },
        {
          Target: 'backend/Dockerfile',
          Class: 'config',
          Type: 'dockerfile',
          Misconfigurations: [
            {
              ID: 'DS-0002',
              Severity: 'HIGH',
              Title: "Image user should not be 'root'",
              Resolution: "Add 'USER <non root user name>' line to the Dockerfile",
              PrimaryURL: 'https://avd.aquasec.com/misconfig/ds-0002',
              Type: 'Dockerfile Security Check',
              CauseMetadata: {},
            },
          ],
        },
        {
          Target: 'iac/terraform/main.tf',
          Class: 'config',
          Type: 'terraform',
          Misconfigurations: [
            {
              ID: 'AWS-0053',
              Severity: 'HIGH',
              Title: 'Load balancer is exposed to the internet.',
              PrimaryURL: 'https://avd.aquasec.com/misconfig/aws-0053',
              Type: 'Terraform Security Check',
              CauseMetadata: { StartLine: 194 },
            },
          ],
        },
      ],
    })

    expect(findings.map((f) => f.ruleId)).toEqual(['CVE-2024-22195', 'DS-0002', 'AWS-0053'])
    expect(findings[0]).toMatchObject({
      severity: Severity.MEDIUM,
      file: 'backend/uv.lock',
      component: 'backend',
      title: 'CVE-2024-22195 in jinja2 3.1.2',
      extra: { package: 'jinja2', fixed_version: '3.1.3' },
    })
    expect(findings[1]).toMatchObject({ severity: Severity.HIGH, line: 0 })
    expect(findings[2]).toMatchObject({
      severity: Severity.HIGH,
      file: 'iac/terraform/main.tf',
      line: 194,
    })
  })

  it('returns [] when Results is absent', () => {
    expect(trivyFsAdapter.parse({})).toEqual([])
    expect(trivyFsAdapter.parse(null)).toEqual([])
  })
})

describe('trivyImageAdapter.parse', () => {
  it('extracts image vulnerabilities', () => {
    const findings = trivyImageAdapter.parse({
      Results: [
        {
          Target: 'myproj-web:latest',
          Vulnerabilities: [
            {
              VulnerabilityID: 'CVE-2024-9',
              PkgName: 'openssl',
              InstalledVersion: '1.1',
              Severity: 'MEDIUM',
            },
          ],
        },
      ],
    })
    expect(findings).toHaveLength(1)
    expect(findings[0]).toMatchObject({
      tool: 'trivy-image',
      ruleId: 'CVE-2024-9',
      severity: Severity.MEDIUM,
    })
  })
})

describe('buildCommand', () => {
  const ROOT = '/abs/project'
  const RUN = '/abs/project/.dude/sec-run'

  it('bandit mounts the project and writes an in-container report path', () => {
    const cmd = banditAdapter.buildCommand(ROOT, RUN, OPTS)
    expect(cmd[0]).toBe('docker')
    expect(cmd).toContain(`${ROOT}:/src`)
    expect(cmd.join(' ')).toContain('/src/.dude/sec-run/bandit.json')
  })

  it('bandit skips virtualenvs, node_modules and the tests packages', () => {
    const script = banditAdapter.buildCommand(ROOT, RUN, OPTS).at(-1) ?? ''
    expect(script).toContain(`--exclude '${BANDIT_EXCLUDE}'`)
    expect(BANDIT_EXCLUDE.split(',')).toEqual(['*/.venv/*', '*/node_modules/*', '*/tests/*'])
  })

  it('trivy-image runs from the project root, so its ignore file is found', () => {
    const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, OPTS)
    const w = cmd.indexOf('-w')
    expect(cmd[w + 1]).toBe('/src')
    expect(w).toBeLessThan(cmd.indexOf('image'))
  })

  it('trivy-fs skips noisy dirs and outputs JSON', () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    expect(cmd).toContain('--skip-dirs')
    expect(cmd.join(' ')).toContain('node_modules,private')
    expect(cmd).toContain('json')
  })

  it('trivy-fs skips .terraform, so vendored module source is not scanned', () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    const idx = cmd.indexOf('--skip-dirs')
    expect(cmd[idx + 1]?.split(',')).toContain('.terraform')
  })

  it('trivy-fs excludes downloaded terraform modules', () => {
    // --skip-dirs is not enough on its own: terraform misconfigurations are
    // attributed to the module's remote source URL, not to .terraform/.
    expect(trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)).toContain(
      '--tf-exclude-downloaded-modules',
    )
  })

  it('trivy-fs passes --ignorefile only when the project ships one', () => {
    // ROOT is a fixture path with no security/.trivyignore.yaml on disk.
    expect(trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)).not.toContain('--ignorefile')
  })

  it('trivy-fs and trivy-image pass the ignore file when the project ships one', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'dude-trivyignore-'))
    try {
      mkdirSync(path.join(root, 'security'))
      writeFileSync(path.join(root, 'security', '.trivyignore.yaml'), 'vulnerabilities: []\n')
      for (const adapter of [trivyFsAdapter, trivyImageAdapter]) {
        const cmd = adapter.buildCommand(root, path.join(root, 'run'), OPTS)
        const i = cmd.indexOf('--ignorefile')
        expect(cmd[i + 1]).toBe('security/.trivyignore.yaml')
      }
      expect(trivyImageAdapter.buildCommand(ROOT, RUN, OPTS)).not.toContain('--ignorefile')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  describe('trivy-image target image resolution', () => {
    const ENV = 'TRIVY_TARGET_IMAGE'
    const original = process.env[ENV]
    afterEach(() => {
      if (original === undefined) delete process.env[ENV]
      else process.env[ENV] = original
    })

    it('uses explicit opts.targetImage first', () => {
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, { ...OPTS, targetImage: 'custom:tag' })
      expect(cmd).toContain('custom:tag')
    })

    it('falls back to TRIVY_TARGET_IMAGE env var', () => {
      process.env[ENV] = 'env-image:v1'
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, OPTS)
      expect(cmd).toContain('env-image:v1')
    })

    it('defaults to the backend image docker compose builds', () => {
      delete process.env[ENV]
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, OPTS)
      expect(cmd.at(-1)).toBe('myproj-backend:latest')
    })

    it('names the image to build when it writes no report', () => {
      delete process.env[ENV]
      const hint = trivyImageAdapter.noReportHint?.(OPTS) ?? ''
      expect(hint).toContain('myproj-backend:latest')
      expect(hint).toContain('dude up --build')
      expect(hint).toContain('TRIVY_TARGET_IMAGE')
    })
  })

  describe('trivy-image from a docker save archive', () => {
    it('reads an archive inside the project through /src, with no Docker socket', () => {
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, {
        ...OPTS,
        targetImage: 'private/security-images/backend.tar',
      })
      expect(cmd.slice(-2)).toEqual(['--input', '/src/private/security-images/backend.tar'])
      expect(cmd.join(' ')).not.toContain('docker.sock')
    })

    it('mounts the directory of an archive outside the project, read-only', () => {
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, {
        ...OPTS,
        targetImage: '/tmp/images/backend.tar',
      })
      expect(cmd).toContain('/tmp/images:/image:ro')
      expect(cmd.slice(-2)).toEqual(['--input', '/image/backend.tar'])
      expect(cmd.join(' ')).not.toContain('docker.sock')
    })

    it('reaches an image named by tag through the Docker socket', () => {
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, { ...OPTS, targetImage: 'app:scan' })
      expect(cmd).toContain('/var/run/docker.sock:/var/run/docker.sock')
      expect(cmd.at(-1)).toBe('app:scan')
      expect(cmd).not.toContain('--input')
    })
  })

  describe('scanner caches', () => {
    it('are named volumes by default', () => {
      expect(banditAdapter.buildCommand(ROOT, RUN, OPTS)).toContain(
        'myproj-pip-cache:/root/.cache/pip',
      )
      for (const adapter of [trivyFsAdapter, trivyImageAdapter]) {
        expect(adapter.buildCommand(ROOT, RUN, OPTS)).toContain('myproj-trivy-cache:/root/.cache/')
      }
    })

    it('are subdirectories of cacheDir when it is set, and no named volume is used', () => {
      const opts = { ...OPTS, cacheDir: `${ROOT}/private/security-cache` }
      expect(banditAdapter.buildCommand(ROOT, RUN, opts)).toContain(
        `${ROOT}/private/security-cache/pip:/root/.cache/pip`,
      )
      for (const adapter of [trivyFsAdapter, trivyImageAdapter]) {
        const cmd = adapter.buildCommand(ROOT, RUN, opts)
        expect(cmd).toContain(`${ROOT}/private/security-cache/trivy:/root/.cache/`)
        expect(cmd.join(' ')).not.toContain('myproj-trivy-cache')
      }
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

  describe('composeImage', () => {
    it('names the image as compose does: lowercased, invalid characters dropped', () => {
      expect(composeImage('myproj', 'backend')).toBe('myproj-backend:latest')
      expect(composeImage('My.Project', 'backend')).toBe('myproject-backend:latest')
      expect(composeImage('_my-proj', 'frontend')).toBe('my-proj-frontend:latest')
    })
  })
})
