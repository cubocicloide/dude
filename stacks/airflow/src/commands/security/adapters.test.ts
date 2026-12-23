import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'pathe'
import { describe, expect, it } from 'vitest'
import {
  adapterOpts,
  banditAdapter,
  semgrepAdapter,
  trivyFsAdapter,
  trivyImageAdapter,
} from './adapters'
import { Severity } from './models'

const OPTS = { cachePrefix: 'myproj' }

describe('bandit and semgrep command lines', () => {
  const ROOT = '/abs/project'
  const RUN = '/abs/project/.dude/sec-run'

  it("scan the project's own Python code: the DAGs and the plugins", () => {
    const bandit = banditAdapter.buildCommand(ROOT, RUN, OPTS).at(-1)
    expect(bandit).toContain('bandit -r airflow/dags airflow/plugins ')
    expect(semgrepAdapter.buildCommand(ROOT, RUN, OPTS).slice(-2)).toEqual([
      'airflow/dags',
      'airflow/plugins',
    ])
  })
})

describe('trivy command lines', () => {
  const ROOT = '/abs/project'
  const RUN = '/abs/project/.dude/sec-run'

  it('trivy-fs skips the task logs dude up writes under airflow/logs', () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    expect(cmd[cmd.indexOf('--skip-dirs') + 1]?.split(',')).toContain('airflow/logs')
  })

  it('trivy-image scans the image dude up --build builds for the api-server by default', () => {
    const previous = process.env['TRIVY_TARGET_IMAGE']
    delete process.env['TRIVY_TARGET_IMAGE']
    try {
      expect(trivyImageAdapter.buildCommand(ROOT, RUN, OPTS).at(-1)).toBe(
        'myproj-airflow-apiserver:latest',
      )
    } finally {
      if (previous !== undefined) process.env['TRIVY_TARGET_IMAGE'] = previous
    }
  })

  it('trivy-fs skips .terraform, so vendored provider and module code is not scanned', () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    const idx = cmd.indexOf('--skip-dirs')
    expect(cmd[idx + 1]?.split(',')).toEqual(
      expect.arrayContaining(['private', '.venv', '.terraform']),
    )
  })

  it("trivy-fs skips node_modules, so the dude stack's own templates are not scanned", () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    expect(cmd[cmd.indexOf('--skip-dirs') + 1]?.split(',')).toContain('node_modules')
  })

  it('trivy-fs excludes downloaded terraform modules', () => {
    // --skip-dirs is not enough on its own: terraform misconfigurations are
    // attributed to the module's remote source URL, not to .terraform/.
    expect(trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)).toContain(
      '--tf-exclude-downloaded-modules',
    )
  })

  it('trivy-fs and trivy-image pass --ignorefile only when the project ships one', () => {
    // ROOT is a fixture path with no security/.trivyignore.yaml on disk.
    expect(trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)).not.toContain('--ignorefile')
    expect(trivyImageAdapter.buildCommand(ROOT, RUN, OPTS)).not.toContain('--ignorefile')

    const root = mkdtempSync(path.join(tmpdir(), 'dude-trivyignore-'))
    try {
      mkdirSync(path.join(root, 'security'))
      writeFileSync(path.join(root, 'security', '.trivyignore.yaml'), 'misconfigurations: []\n')
      for (const adapter of [trivyFsAdapter, trivyImageAdapter]) {
        const cmd = adapter.buildCommand(root, path.join(root, 'run'), OPTS)
        const i = cmd.indexOf('--ignorefile')
        expect(cmd[i + 1]).toBe('security/.trivyignore.yaml')
      }
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  describe('trivy-image from a docker save archive', () => {
    it('reads an archive inside the project through /src, with no Docker socket', () => {
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, {
        ...OPTS,
        targetImage: 'private/security-images/airflow.tar',
      })
      expect(cmd.slice(-2)).toEqual(['--input', '/src/private/security-images/airflow.tar'])
      expect(cmd.join(' ')).not.toContain('docker.sock')
    })

    it('mounts the directory of an archive outside the project, read-only', () => {
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, {
        ...OPTS,
        targetImage: '/tmp/images/airflow.tar',
      })
      expect(cmd).toContain('/tmp/images:/image:ro')
      expect(cmd.slice(-2)).toEqual(['--input', '/image/airflow.tar'])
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
})

describe('trivyFsAdapter.parse', () => {
  // Shaped like the trivy 0.77.0 reports on an airflow scaffold (requirements.txt is
  // Type pip); the CVE itself is illustrative. Misconfigurations use the IDs 0.77.0 reports.
  it('parses a trivy 0.77.0 report: requirements.txt vulnerabilities and the rule IDs', () => {
    const findings = trivyFsAdapter.parse({
      Results: [
        {
          Target: 'airflow/requirements.txt',
          Class: 'lang-pkgs',
          Type: 'pip',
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
          Target: 'airflow/Dockerfile.prod',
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
      file: 'airflow/requirements.txt',
      component: 'deps',
      title: 'CVE-2024-22195 in jinja2 3.1.2',
      extra: { package: 'jinja2', fixed_version: '3.1.3' },
    })
    expect(findings[1]).toMatchObject({ severity: Severity.HIGH, line: 0, component: 'docker' })
    expect(findings[2]).toMatchObject({
      severity: Severity.HIGH,
      file: 'iac/terraform/main.tf',
      line: 194,
      component: 'iac',
    })
  })
})

describe('banditAdapter.parse', () => {
  it('classifies a finding by where it is: DAGs or plugins', () => {
    const findings = banditAdapter.parse({
      results: [
        {
          filename: './airflow/dags/examples/example_etl.py',
          issue_severity: 'MEDIUM',
          test_id: 'B108',
          test_name: 'hardcoded_tmp_directory',
          line_number: 7,
        },
        {
          filename: 'airflow/plugins/ops_toolkit/macros.py',
          issue_severity: 'LOW',
          test_id: 'B311',
          line_number: 3,
        },
      ],
    })
    expect(findings.map((f) => [f.file, f.component])).toEqual([
      ['airflow/dags/examples/example_etl.py', 'dags'],
      ['airflow/plugins/ops_toolkit/macros.py', 'plugins'],
    ])
  })
})
