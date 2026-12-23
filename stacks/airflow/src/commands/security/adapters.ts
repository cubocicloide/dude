import { existsSync } from 'node:fs'
import path from 'pathe'
import { type Finding, Severity, parseSeverity } from './models.js'

// ── Adapter interface ──────────────────────────────────────────────────────────

export interface AdapterOpts {
  /** Used as a prefix for Docker named volumes (e.g. the project directory name). */
  cachePrefix: string
  /**
   * A directory for the scanners' caches, bind-mounted in place of the
   * `<cachePrefix>-*` named volumes: `DUDE_SECURITY_CACHE_DIR`. CI runners that
   * allow no named volume (Bitbucket Pipelines) need it, and a CI cache can keep it.
   */
  cacheDir?: string
  /** Override the Docker image tag for `trivy-image`. Defaults to the Airflow image `dude up --build` builds. */
  targetImage?: string
}

export interface Adapter {
  name: string
  buildCommand(projectRoot: string, runDir: string, opts: AdapterOpts): string[]
  parse(data: unknown): Finding[]
  /** What to do when the scanner writes no report, when the usual cause is known. */
  noReportHint?(opts: AdapterOpts): string
}

// ── Shared helpers ─────────────────────────────────────────────────────────────

function reportInContainer(projectRoot: string, runDir: string, name: string): string {
  return `/src/${path.relative(projectRoot, path.join(runDir, `${name}.json`))}`
}

/** The `-v` source:target of a scanner cache: a subdirectory of `cacheDir`, else a named volume. */
export function cacheMount(opts: AdapterOpts, name: string, target: string): string {
  return opts.cacheDir
    ? `${path.join(opts.cacheDir, name)}:${target}`
    : `${opts.cachePrefix}-${name}-cache:${target}`
}

/** The adapter options for a project, from its directory and the environment. */
export function adapterOpts(
  projectRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): AdapterOpts {
  const cacheDir = env['DUDE_SECURITY_CACHE_DIR']
  return {
    cachePrefix: path.basename(projectRoot),
    ...(cacheDir ? { cacheDir: path.resolve(projectRoot, cacheDir) } : {}),
  }
}

/** Classify a finding's component by its repo-relative path. */
function componentOf(filePath: string): string {
  if (filePath.startsWith('airflow/dags/')) return 'dags'
  if (filePath.startsWith('airflow/plugins/')) return 'plugins'
  if (isDockerFile(filePath)) return 'docker'
  return 'repo'
}

function isDockerFile(filePath: string): boolean {
  return /(^|\/)Dockerfile(\.[\w-]+)?$/.test(filePath) || filePath.includes('docker-compose')
}

/** The project's own Python code: DAGs and plugins. */
const PYTHON_SOURCES = ['airflow/dags', 'airflow/plugins']

// ── Bandit ────────────────────────────────────────────────────────────────────

const BANDIT_SEV: Record<string, Severity> = {
  UNDEFINED: Severity.UNKNOWN,
  LOW: Severity.LOW,
  MEDIUM: Severity.MEDIUM,
  HIGH: Severity.HIGH,
}

/**
 * Paths bandit skips, as globs matched against the whole path (`*` crosses `/`).
 * A virtualenv or node_modules inside the scanned tree is third-party code, and
 * the tests live in a `tests/` package wherever the stack puts one.
 */
export const BANDIT_EXCLUDE = '*/.venv/*,*/node_modules/*,*/tests/*'

export const banditAdapter: Adapter = {
  name: 'bandit',
  buildCommand(projectRoot, runDir, opts) {
    const report = reportInContainer(projectRoot, runDir, 'bandit')
    const banditCmd =
      'pip install --quiet --disable-pip-version-check bandit[toml]==1.7.9 && ' +
      `bandit -r ${PYTHON_SOURCES.join(' ')} -f json -o ${report} ` +
      `--exclude '${BANDIT_EXCLUDE}'`
    return [
      'docker',
      'run',
      '--rm',
      '-v',
      `${projectRoot}:/src`,
      '-v',
      cacheMount(opts, 'pip', '/root/.cache/pip'),
      '-w',
      '/src',
      'python:3.13-slim',
      'sh',
      '-c',
      banditCmd,
    ]
  },
  parse(data) {
    if (typeof data !== 'object' || data === null) return []
    const results = (data as Record<string, unknown>)['results']
    if (!Array.isArray(results)) return []
    const findings: Finding[] = []
    for (const item of results) {
      if (typeof item !== 'object' || item === null) continue
      const r = item as Record<string, unknown>
      const filePath = String(r['filename'] ?? '').replace(/^\.\//, '')
      const sevKey = String(r['issue_severity'] ?? '').toUpperCase()
      const ruleId = String(r['test_id'] ?? 'BANDIT')
      const cweObj = r['issue_cwe'] as Record<string, unknown> | null | undefined
      findings.push({
        tool: 'bandit',
        ruleId,
        severity: BANDIT_SEV[sevKey] ?? Severity.UNKNOWN,
        title: String(r['test_name'] ?? ruleId),
        message: String(r['issue_text'] ?? ''),
        file: filePath,
        line: Number(r['line_number'] ?? 0) || 0,
        component: componentOf(filePath),
        extra: {
          confidence: String(r['issue_confidence'] ?? ''),
          cwe: String(cweObj?.['id'] ?? ''),
          more_info: String(r['more_info'] ?? ''),
        },
      })
    }
    return findings
  },
}

// ── Semgrep ───────────────────────────────────────────────────────────────────

const SEMGREP_IMAGE = 'returntocorp/semgrep:1.86.0'

// Curated rulesets for Airflow's Python code (DAGs and plugins).
const SEMGREP_CONFIGS = ['p/security-audit', 'p/python', 'p/dockerfile']

const SEMGREP_SEV: Record<string, Severity> = {
  INFO: Severity.INFO,
  WARNING: Severity.MEDIUM,
  ERROR: Severity.HIGH,
}

export const semgrepAdapter: Adapter = {
  name: 'semgrep',
  buildCommand(projectRoot, runDir, _opts) {
    const report = reportInContainer(projectRoot, runDir, 'semgrep')
    const cmd = [
      'docker',
      'run',
      '--rm',
      '-v',
      `${projectRoot}:/src`,
      '-w',
      '/src',
      SEMGREP_IMAGE,
      'semgrep',
      'scan',
      '--json',
      '--output',
      report,
      '--error',
      '--exclude',
      'private',
      '--exclude',
      '.venv',
    ]
    for (const cfg of SEMGREP_CONFIGS) {
      cmd.push('--config', cfg)
    }
    cmd.push(...PYTHON_SOURCES)
    return cmd
  },
  parse(data) {
    if (typeof data !== 'object' || data === null) return []
    const results = (data as Record<string, unknown>)['results']
    if (!Array.isArray(results)) return []
    const findings: Finding[] = []
    for (const item of results) {
      if (typeof item !== 'object' || item === null) continue
      const r = item as Record<string, unknown>
      const extra = (r['extra'] as Record<string, unknown>) ?? {}
      const metadata = (extra['metadata'] as Record<string, unknown>) ?? {}
      const rawSev = String(extra['severity'] ?? '').toUpperCase()
      const filePath = String(r['path'] ?? '')
      const checkId = String(r['check_id'] ?? 'SEMGREP')
      const shortlink = String(metadata['shortlink'] ?? '')
      const title = (shortlink ? (shortlink.split('/').at(-1) ?? '') : '') || checkId
      const cwe = metadata['cwe']
      const owasp = metadata['owasp']
      const start = r['start'] as Record<string, unknown> | undefined
      findings.push({
        tool: 'semgrep',
        ruleId: checkId,
        severity: SEMGREP_SEV[rawSev] ?? Severity.UNKNOWN,
        title,
        message: String(extra['message'] ?? '').trim(),
        file: filePath,
        line: Number(start?.['line'] ?? 0) || 0,
        component: componentOf(filePath),
        extra: {
          cwe: Array.isArray(cwe) ? cwe.join(',') : '',
          owasp: Array.isArray(owasp) ? owasp.join(',') : '',
          category: String(metadata['category'] ?? ''),
        },
      })
    }
    return findings
  },
}

// ── Trivy (shared) ────────────────────────────────────────────────────────────

// 0.52.2 read no uv.lock, so the Python dependencies went unscanned. 0.77.0
// reports misconfigurations as `AWS-0053`, `DS-0002`, …, the IDs the ignore files
// use; it still matches the older `AVD-AWS-0053` and `DS002` there.
const TRIVY_IMAGE = 'aquasec/trivy:0.77.0'

const TRIVY_SEV: Record<string, Severity> = {
  UNKNOWN: Severity.UNKNOWN,
  LOW: Severity.LOW,
  MEDIUM: Severity.MEDIUM,
  HIGH: Severity.HIGH,
  CRITICAL: Severity.CRITICAL,
}

function trivyComponent(filePath: string): string {
  if (filePath.startsWith('airflow/dags/')) return 'dags'
  if (filePath.startsWith('airflow/plugins/')) return 'plugins'
  if (isDockerFile(filePath)) return 'docker'
  if (filePath.startsWith('iac/')) return 'iac'
  return 'deps'
}

// ── Trivy FS ──────────────────────────────────────────────────────────────────

/**
 * Directories trivy must not descend into. `.terraform` is where `dude iac
 * init` vendors provider and module code; skipping it keeps the vuln/secret
 * scanners off code we did not write. `node_modules` holds only the dude
 * toolchain (dev dependencies, which trivy does not report on), and with it the
 * stack's templates, whose Dockerfiles and Terraform would be scanned as if they
 * were the project's. `airflow/logs` holds the task logs `dude up` writes.
 *
 * Note this does *not* cover terraform misconfigurations — see
 * `--tf-exclude-downloaded-modules` below.
 */
const TRIVY_SKIP_DIRS = 'node_modules,private,.venv,airflow/logs,.terraform'

/** Trivy's ignore file, when the project ships one (see `security/.trivyignore.yaml`). */
const TRIVY_IGNORE_FILE = 'security/.trivyignore.yaml'

/** `--ignorefile` for trivy-fs and trivy-image, when the project ships the file. */
function trivyIgnoreArgs(projectRoot: string): string[] {
  return existsSync(path.join(projectRoot, TRIVY_IGNORE_FILE))
    ? ['--ignorefile', TRIVY_IGNORE_FILE]
    : []
}

export const trivyFsAdapter: Adapter = {
  name: 'trivy-fs',
  buildCommand(projectRoot, runDir, opts) {
    const report = reportInContainer(projectRoot, runDir, 'trivy-fs')
    return [
      'docker',
      'run',
      '--rm',
      '-v',
      `${projectRoot}:/src`,
      '-v',
      cacheMount(opts, 'trivy', '/root/.cache/'),
      '-w',
      '/src',
      TRIVY_IMAGE,
      'fs',
      '--scanners',
      'vuln,misconfig,secret',
      '--format',
      'json',
      '--output',
      report,
      '--skip-dirs',
      TRIVY_SKIP_DIRS,
      // Terraform misconfigurations are reported against a downloaded module's
      // *source*, not the local path it was vendored to — so --skip-dirs cannot
      // suppress them.
      '--tf-exclude-downloaded-modules',
      ...trivyIgnoreArgs(projectRoot),
      '.',
    ]
  },
  parse(data) {
    if (typeof data !== 'object' || data === null) return []
    const results = (data as Record<string, unknown>)['Results']
    if (!Array.isArray(results)) return []
    const findings: Finding[] = []

    for (const item of results) {
      if (typeof item !== 'object' || item === null) continue
      const r = item as Record<string, unknown>
      const target = String(r['Target'] ?? '')

      for (const v of Array.isArray(r['Vulnerabilities']) ? r['Vulnerabilities'] : []) {
        if (typeof v !== 'object' || v === null) continue
        const vr = v as Record<string, unknown>
        const ruleId = String(vr['VulnerabilityID'] ?? 'CVE-UNKNOWN')
        const pkg = String(vr['PkgName'] ?? '')
        const installed = String(vr['InstalledVersion'] ?? '')
        findings.push({
          tool: 'trivy-fs',
          ruleId,
          severity: TRIVY_SEV[String(vr['Severity'] ?? '').toUpperCase()] ?? Severity.UNKNOWN,
          title: `${ruleId} in ${pkg} ${installed}`.trim(),
          message: String(vr['Title'] ?? vr['Description'] ?? '').trim(),
          file: target,
          line: 0,
          component: trivyComponent(target),
          extra: {
            package: pkg,
            installed_version: installed,
            fixed_version: String(vr['FixedVersion'] ?? ''),
            primary_url: String(vr['PrimaryURL'] ?? ''),
          },
        })
      }

      for (const m of Array.isArray(r['Misconfigurations']) ? r['Misconfigurations'] : []) {
        if (typeof m !== 'object' || m === null) continue
        const mr = m as Record<string, unknown>
        const cause = (mr['CauseMetadata'] as Record<string, unknown>) ?? {}
        const ruleId = String(mr['ID'] ?? 'MISCONFIG')
        findings.push({
          tool: 'trivy-fs',
          ruleId,
          severity: TRIVY_SEV[String(mr['Severity'] ?? '').toUpperCase()] ?? Severity.UNKNOWN,
          title: String(mr['Title'] ?? ruleId),
          message: String(mr['Description'] ?? '').trim(),
          file: target,
          line: Number(cause['StartLine'] ?? 0) || 0,
          component: trivyComponent(target),
          extra: {
            resolution: String(mr['Resolution'] ?? ''),
            primary_url: String(mr['PrimaryURL'] ?? ''),
            service: String(mr['Type'] ?? ''),
          },
        })
      }

      for (const s of Array.isArray(r['Secrets']) ? r['Secrets'] : []) {
        if (typeof s !== 'object' || s === null) continue
        const sr = s as Record<string, unknown>
        const ruleId = String(sr['RuleID'] ?? 'SECRET')
        findings.push({
          tool: 'trivy-fs',
          ruleId,
          severity: TRIVY_SEV[String(sr['Severity'] ?? '').toUpperCase()] ?? Severity.HIGH,
          title: String(sr['Title'] ?? ruleId),
          message: String(sr['Match'] ?? '').trim(),
          file: target,
          line: Number(sr['StartLine'] ?? 0) || 0,
          component: trivyComponent(target),
          extra: { category: String(sr['Category'] ?? '') },
        })
      }
    }
    return findings
  },
}

// ── Trivy Image ───────────────────────────────────────────────────────────────

/**
 * The image docker compose builds for a service: `<project>-<service>`, the
 * project being the directory name lowercased, without the characters compose
 * does not allow in a project name.
 */
export function composeImage(projectDir: string, service: string): string {
  const project = projectDir
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^[^a-z0-9]+/, '')
  return `${project}-${service}:latest`
}

/**
 * The image trivy-image scans: the option, `TRIVY_TARGET_IMAGE`, else the image
 * `dude up --build` builds for the api-server. Every component runs the same
 * image, built from airflow/Dockerfile: the official Airflow image plus
 * requirements.txt, as airflow/Dockerfile.prod is, which only adds the code.
 */
function trivyTargetImage(opts: AdapterOpts): string {
  return (
    opts.targetImage ??
    process.env['TRIVY_TARGET_IMAGE'] ??
    composeImage(opts.cachePrefix, 'airflow-apiserver')
  )
}

/**
 * How trivy reaches the image: by name through the Docker socket, or, when the
 * target is a `docker save` archive (a path ending in `.tar`, relative to the
 * project), from the file, with no socket mounted (Bitbucket Pipelines allows
 * none). An archive inside the project is read through the `/src` mount.
 */
function trivyImageSource(
  projectRoot: string,
  target: string,
): { mounts: string[]; args: string[] } {
  if (!target.endsWith('.tar')) {
    return { mounts: ['-v', '/var/run/docker.sock:/var/run/docker.sock'], args: [target] }
  }
  const archive = path.resolve(projectRoot, target)
  const relative = path.relative(projectRoot, archive)
  if (!relative.startsWith('..') && !path.isAbsolute(relative)) {
    return { mounts: [], args: ['--input', `/src/${relative}`] }
  }
  return {
    mounts: ['-v', `${path.dirname(archive)}:/image:ro`],
    args: ['--input', `/image/${path.basename(archive)}`],
  }
}

export const trivyImageAdapter: Adapter = {
  name: 'trivy-image',
  buildCommand(projectRoot, runDir, opts) {
    const report = reportInContainer(projectRoot, runDir, 'trivy-image')
    const source = trivyImageSource(projectRoot, trivyTargetImage(opts))
    return [
      'docker',
      'run',
      '--rm',
      ...source.mounts,
      '-v',
      `${projectRoot}:/src`,
      '-v',
      cacheMount(opts, 'trivy', '/root/.cache/'),
      // From the project root, trivy reads the project's `.trivyignore`.
      '-w',
      '/src',
      TRIVY_IMAGE,
      'image',
      '--format',
      'json',
      '--output',
      report,
      '--severity',
      'MEDIUM,HIGH,CRITICAL',
      ...trivyIgnoreArgs(projectRoot),
      ...source.args,
    ]
  },
  noReportHint(opts) {
    return (
      `trivy-image scans a built image, ${trivyTargetImage(opts)}: build it with ` +
      '`dude up --build`, name another (the production image `dude iac build` builds, ' +
      'for one) with TRIVY_TARGET_IMAGE, or leave trivy-image ' +
      'out with --only bandit,semgrep,trivy-fs. A `docker save` archive (a path ending ' +
      'in .tar) is read from the file.'
    )
  },
  parse(data) {
    if (typeof data !== 'object' || data === null) return []
    const results = (data as Record<string, unknown>)['Results']
    if (!Array.isArray(results)) return []
    const findings: Finding[] = []
    for (const item of results) {
      if (typeof item !== 'object' || item === null) continue
      const r = item as Record<string, unknown>
      const target = String(r['Target'] ?? '')
      for (const v of Array.isArray(r['Vulnerabilities']) ? r['Vulnerabilities'] : []) {
        if (typeof v !== 'object' || v === null) continue
        const vr = v as Record<string, unknown>
        const ruleId = String(vr['VulnerabilityID'] ?? 'CVE-UNKNOWN')
        const pkg = String(vr['PkgName'] ?? '')
        const installed = String(vr['InstalledVersion'] ?? '')
        findings.push({
          tool: 'trivy-image',
          ruleId,
          severity: TRIVY_SEV[String(vr['Severity'] ?? '').toUpperCase()] ?? Severity.UNKNOWN,
          title: `${ruleId} in ${pkg} ${installed}`.trim(),
          message: String(vr['Title'] ?? vr['Description'] ?? '').trim(),
          file: target,
          line: 0,
          component: trivyComponent(target),
          extra: {
            package: pkg,
            installed_version: installed,
            fixed_version: String(vr['FixedVersion'] ?? ''),
            primary_url: String(vr['PrimaryURL'] ?? ''),
          },
        })
      }
    }
    return findings
  },
}

// ── Registry ──────────────────────────────────────────────────────────────────

export const ALL_ADAPTERS: Record<string, Adapter> = {
  bandit: banditAdapter,
  semgrep: semgrepAdapter,
  'trivy-fs': trivyFsAdapter,
  'trivy-image': trivyImageAdapter,
}

export const DEFAULT_ADAPTERS = ['bandit', 'semgrep', 'trivy-fs', 'trivy-image']

// Re-export for convenience
export { parseSeverity }
