// node --test scripts/template-health/
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  MARKER,
  MAX_BODY,
  aggregate,
  itemCount,
  parseFindings,
  parseRenovateLog,
  renderReport,
  templateCandidates,
  templateFor,
} from './lib.mjs'

const log = (config) =>
  [
    'not json',
    JSON.stringify({ msg: 'something else' }),
    JSON.stringify({ msg: 'packageFiles with updates', config }),
  ].join('\n')

test('parseRenovateLog keeps changes to what the files declare', () => {
  const updates = parseRenovateLog(
    log({
      npm: [
        {
          packageFile: 'frontend/package.json',
          deps: [
            { depName: 'vite', currentValue: '^5.4.0', updates: [{ updateType: 'major', newValue: '^8.0.0' }] },
            // In range: every new project already gets it.
            { depName: 'antd', currentValue: '^5.24.0', updates: [{ updateType: 'minor', newValue: '^5.24.0', isLockfileUpdate: true }] },
            { depName: 'react', currentValue: '^19.0.0', updates: [{ updateType: 'minor', newValue: '^19.0.0' }] },
            { depName: 'old', currentValue: '1.0.0', updates: [{ updateType: 'lockFileMaintenance', newValue: '1.0.1' }] },
          ],
        },
        {
          packageFile: 'package.json',
          deps: [{ depName: '@cubocicloide/dude', currentValue: '0.20.0', updates: [{ updateType: 'minor', newValue: '0.21.0' }] }],
        },
      ],
      dockerfile: [
        {
          packageFile: 'backend/Dockerfile',
          deps: [
            { depName: 'python', currentValue: '3.13-slim', updates: [{ updateType: 'minor', newValue: '3.15-slim' }] },
            { depName: 'curl', skipReason: 'unspecified-version' },
          ],
        },
      ],
    }),
  )
  assert.deepEqual(updates, [
    { manager: 'npm', file: 'frontend/package.json', dep: 'vite', current: '^5.4.0', proposed: '^8.0.0', type: 'major' },
    { manager: 'dockerfile', file: 'backend/Dockerfile', dep: 'python', current: '3.13-slim', proposed: '3.15-slim', type: 'minor' },
  ])
})

test('parseRenovateLog fails when the lookup did not run', () => {
  assert.throws(() => parseRenovateLog('{"msg":"start"}\n'), /did not run/)
})

test('parseFindings traces lockfiles to manifests and images to their Dockerfile', () => {
  const report = {
    findings: [
      {
        tool: 'trivy-fs',
        rule_id: 'CVE-1',
        severity: 'HIGH',
        title: 'CVE-1 in glob',
        file: 'e2e/pnpm-lock.yaml',
        line: 0,
        extra: { package: 'glob', installed_version: '10.5.0', fixed_version: '10.5.1' },
      },
      {
        tool: 'trivy-fs',
        rule_id: 'CVE-2',
        severity: 'LOW',
        title: 'CVE-2 in django',
        file: 'backend/uv.lock',
        extra: { package: 'django', installed_version: '6.0', fixed_version: '' },
      },
      { tool: 'trivy-fs', rule_id: 'DS002', severity: 'HIGH', title: 'root user', file: 'backend/Dockerfile', line: 3, extra: {} },
    ],
  }
  const [vuln, unfixed, finding] = parseFindings(report)
  assert.equal(vuln.kind, 'vulnerability')
  assert.equal(vuln.file, 'e2e/package.json')
  assert.equal(unfixed.kind, 'unfixed')
  assert.equal(unfixed.file, 'backend/pyproject.toml')
  assert.equal(finding.kind, 'finding')
  assert.equal(finding.file, 'backend/Dockerfile')

  const image = parseFindings(
    { findings: [{ tool: 'trivy-image', rule_id: 'CVE-3', severity: 'CRITICAL', file: 'img (alpine 3.21)', extra: { package: 'openssl', fixed_version: '3.1' } }] },
    'frontend/Dockerfile.prod',
  )
  assert.equal(image[0].file, 'frontend/Dockerfile.prod')
})

test('templateCandidates covers dotfiles shipped as _name and the .hbs suffix', () => {
  assert.deepEqual(templateCandidates('.github/workflows/ci.yml'), [
    '.github/workflows/ci.yml',
    '.github/workflows/ci.yml.hbs',
    '_github/workflows/ci.yml',
    '_github/workflows/ci.yml.hbs',
  ])
})

test('templateFor takes the last applied overlay that holds the file', () => {
  const files = new Set([
    'base/frontend/package.json.hbs',
    'base/backend/Dockerfile',
    'aws-eks/backend/Dockerfile.prod.hbs',
    'azure-aks/backend/Dockerfile.prod.hbs',
    'ci-github/_github/workflows/pull-request.yml.hbs',
  ])
  const exists = (p) => files.has(p)
  const overlays = ['base', 'postgres', 'azure-aks', 'ci-github']
  assert.equal(templateFor('frontend/package.json', overlays, exists), 'base/frontend/package.json.hbs')
  assert.equal(templateFor('backend/Dockerfile.prod', overlays, exists), 'azure-aks/backend/Dockerfile.prod.hbs')
  assert.equal(
    templateFor('.github/workflows/pull-request.yml', overlays, exists),
    'ci-github/_github/workflows/pull-request.yml.hbs',
  )
  assert.equal(templateFor('backend/uv.lock', overlays, exists), null)
})

test('a root project: its lockfile traces to the root package.json and its template', () => {
  // react-native-firebase generates one pnpm project at the root of the scaffold.
  const [vuln] = parseFindings({
    findings: [
      {
        tool: 'trivy-fs',
        rule_id: 'CVE-4',
        severity: 'HIGH',
        title: 'CVE-4 in plist',
        file: 'pnpm-lock.yaml',
        extra: { package: 'plist', installed_version: '3.1.0', fixed_version: '3.1.1' },
      },
    ],
  })
  assert.equal(vuln.file, 'package.json')
  const exists = (p) => p === 'base/package.json.hbs'
  assert.equal(templateFor(vuln.file, ['base'], exists), 'base/package.json.hbs')
})

test('airflow: a requirements.txt finding traces to its template, with no lockfile in between', () => {
  // airflow pins its packages in airflow/requirements.txt: trivy-fs reports there.
  const [vuln] = parseFindings({
    findings: [
      {
        tool: 'trivy-fs',
        rule_id: 'CVE-5',
        severity: 'CRITICAL',
        title: 'CVE-5 in authlib',
        file: 'airflow/requirements.txt',
        extra: { package: 'authlib', installed_version: '1.3.2', fixed_version: '1.6.5' },
      },
    ],
  })
  assert.equal(vuln.file, 'airflow/requirements.txt')
  const exists = (p) => p === 'base/airflow/requirements.txt.hbs'
  assert.equal(templateFor(vuln.file, ['base', 'aws-ecs'], exists), 'base/airflow/requirements.txt.hbs')
})

test('tauri: a Cargo.lock finding traces to src-tauri/Cargo.toml and its template', () => {
  // tauri's Rust crate lives in src-tauri/; scan.sh generates its Cargo.lock.
  const [vuln] = parseFindings({
    findings: [
      {
        tool: 'trivy-fs',
        rule_id: 'CVE-6',
        severity: 'HIGH',
        title: 'CVE-6 in rustls',
        file: 'src-tauri/Cargo.lock',
        extra: { package: 'rustls', installed_version: '0.23.4', fixed_version: '0.23.5' },
      },
    ],
  })
  assert.equal(vuln.kind, 'vulnerability')
  assert.equal(vuln.file, 'src-tauri/Cargo.toml')
  const exists = (p) => p === 'base/src-tauri/Cargo.toml.hbs'
  assert.equal(templateFor(vuln.file, ['base', 'sqlite'], exists), 'base/src-tauri/Cargo.toml.hbs')
})

test('tauri: a crate update from the cargo manager traces to the Cargo.toml template', () => {
  const updates = parseRenovateLog(
    log({
      cargo: [
        {
          packageFile: 'src-tauri/Cargo.toml',
          deps: [{ depName: 'rusqlite', currentValue: '0.44', updates: [{ updateType: 'minor', newValue: '0.45' }] }],
        },
      ],
    }),
  )
  assert.deepEqual(
    updates.map((u) => [u.manager, u.file, u.dep, u.proposed]),
    [['cargo', 'src-tauri/Cargo.toml', 'rusqlite', '0.45']],
  )
  const exists = (p) => p === 'base/src-tauri/Cargo.toml.hbs'
  assert.equal(templateFor(updates[0].file, ['base', 'sqlite'], exists), 'base/src-tauri/Cargo.toml.hbs')
})

test('airflow: an AIRFLOW_VERSION bump is one row per Dockerfile, each traced to its overlay', () => {
  // Both Dockerfiles declare `ARG AIRFLOW_VERSION=…` and `FROM apache/airflow:${AIRFLOW_VERSION}`:
  // Renovate's dockerfile manager proposes the image update in each file.
  const bump = { depName: 'apache/airflow', currentValue: '3.4.1', updates: [{ updateType: 'minor', newValue: '3.5.0' }] }
  const updates = parseRenovateLog(
    log({
      dockerfile: [
        { packageFile: 'airflow/Dockerfile', deps: [bump] },
        { packageFile: 'airflow/Dockerfile.prod', deps: [bump] },
      ],
    }),
  )
  const files = new Set(['base/airflow/Dockerfile', 'aws-ecs/airflow/Dockerfile.prod'])
  const traced = updates.map((u) => ({ ...u, template: templateFor(u.file, ['base', 'aws-ecs'], (p) => files.has(p)) }))
  assert.deepEqual(
    traced.map((u) => [u.dep, u.proposed, u.template]),
    [
      ['apache/airflow', '3.5.0', 'base/airflow/Dockerfile'],
      ['apache/airflow', '3.5.0', 'aws-ecs/airflow/Dockerfile.prod'],
    ],
  )
  const summary = aggregate([{ stack: 'airflow', label: 'entra-id', flags: '', updates: traced, findings: [] }])
  assert.equal(summary.updates.length, 2)
})

const result = (label, extra = {}) => ({
  stack: 'react-x',
  label,
  flags: `--iac ${label}`,
  updates: [
    { manager: 'npm', file: 'frontend/package.json', dep: 'vite', current: '^5', proposed: '^8', type: 'major', template: 'base/frontend/package.json.hbs' },
  ],
  findings: [
    { kind: 'vulnerability', tool: 'trivy-fs', rule: 'CVE-1', severity: 'MEDIUM', package: 'glob', installed: '10.5.0', fixed: '10.5.1', file: 'e2e/package.json', template: 'base/e2e/package.json.hbs', line: 0 },
    { kind: 'vulnerability', tool: 'trivy-fs', rule: 'CVE-2', severity: 'CRITICAL', package: 'glob', installed: '10.5.0', fixed: '10.6.0', file: 'e2e/package.json', template: 'base/e2e/package.json.hbs', line: 0 },
    { kind: 'finding', tool: 'trivy-fs', rule: 'DS002', severity: 'HIGH', title: 'root | user C:\\', file: 'backend/Dockerfile', template: 'base/backend/Dockerfile', line: 3, url: 'https://x/ds002' },
    { kind: 'unfixed', tool: 'trivy-image', rule: 'CVE-9', severity: 'HIGH', package: 'libc', file: 'backend/Dockerfile.prod', template: null, line: 0 },
    { kind: 'finding', tool: 'bandit', rule: 'B101', severity: 'LOW', title: 'assert', file: 'backend/x.py', template: 'base/backend/x.py', line: 1 },
  ],
  ...extra,
})

test('aggregate merges the combinations and groups vulnerabilities by package', () => {
  const summary = aggregate([result('aws-eks'), result('azure-aks')])
  assert.equal(summary.updates.length, 1)
  assert.equal(summary.vulnerabilities.length, 1)
  const [glob] = summary.vulnerabilities
  assert.equal(glob.severity, 'CRITICAL')
  assert.deepEqual([...glob.ids], ['CVE-1', 'CVE-2'])
  assert.deepEqual([...glob.fixedAll], ['10.5.1', '10.6.0'])
  assert.equal(summary.findings.length, 1)
  // Two combinations sharing a template count each unlisted item once.
  assert.deepEqual(summary.unlisted, { unfixed: { HIGH: 1 }, low: 1 })
  assert.equal(itemCount(summary), 3)
})

test('renderReport carries the marker, escapes cells and names the template', () => {
  const body = renderReport('react-x', aggregate([result('aws-eks')]), { runUrl: 'https://run', date: '2026-12-21' })
  assert.ok(body.startsWith(MARKER('react-x')))
  assert.match(body, /\| major \| `vite` \| \^5 \| \^8 \| `base\/frontend\/package.json.hbs` \|/)
  assert.ok(body.includes('root \\| user C:\\\\ |'), 'pipes and backslashes escaped')
  assert.match(body, /\[DS002\]\(https:\/\/x\/ds002\)/)
  assert.match(body, /no fixed version yet: 1 HIGH/)
})

test('renderReport stays under the issue body limit', () => {
  const many = Array.from({ length: 3000 }, (_, i) => ({
    kind: 'finding', tool: 'trivy-fs', rule: `AVD-${i}`, severity: 'HIGH', title: 'x'.repeat(60), file: 'iac/main.tf', template: 'aws-eks/iac/main.tf.hbs', line: i + 1,
  }))
  const body = renderReport('react-x', aggregate([result('aws-eks', { findings: many })]), { runUrl: 'u', date: 'd' })
  assert.ok(body.length <= MAX_BODY)
  assert.match(body, /more, in the workflow run's artifacts/)
})

test('a report with nothing listed counts zero items', () => {
  const summary = aggregate([{ stack: 's', label: 'l', flags: '', updates: [], findings: [] }])
  assert.equal(itemCount(summary), 0)
  assert.match(renderReport('s', summary, { runUrl: 'u', date: 'd' }), /## Updates \(0\)\n\n.*\n\nNone\./)
})
