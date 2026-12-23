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

/**
 * Classify a finding's component by its repo-relative path: the Rust backend
 * (`src-tauri/`), the React frontend (`src/`), else the rest of the repo.
 */
export function componentOf(filePath: string): string {
  if (filePath.startsWith('src-tauri/')) return 'rust'
  if (filePath.startsWith('src/')) return 'frontend'
  return 'repo'
}

// ── Semgrep ───────────────────────────────────────────────────────────────────

const SEMGREP_IMAGE = 'returntocorp/semgrep:1.86.0'

// Curated rulesets for a React + TypeScript frontend and a Rust backend.
export const SEMGREP_CONFIGS = [
  'p/security-audit',
  'p/typescript',
  'p/javascript',
  'p/react',
  'p/rust',
]

/** The code semgrep scans: the frontend and the Rust backend's sources. */
export const SEMGREP_TARGETS = ['src', 'src-tauri/src']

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
      'node_modules',
    ]
    for (const cfg of SEMGREP_CONFIGS) {
      cmd.push('--config', cfg)
    }
    cmd.push(...SEMGREP_TARGETS)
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

// ── Trivy FS ──────────────────────────────────────────────────────────────────

// 0.77.0 reads pnpm's lockfile v9, the format pnpm 9 and later write.
const TRIVY_IMAGE = 'aquasec/trivy:0.77.0'

const TRIVY_SEV: Record<string, Severity> = {
  UNKNOWN: Severity.UNKNOWN,
  LOW: Severity.LOW,
  MEDIUM: Severity.MEDIUM,
  HIGH: Severity.HIGH,
  CRITICAL: Severity.CRITICAL,
}

/** The lockfiles trivy reads the dependencies from: npm (pnpm) and Rust (Cargo). */
export const LOCKFILES = ['pnpm-lock.yaml', 'src-tauri/Cargo.lock']

/** A dependency finding is reported against its lockfile; the rest against their file. */
function trivyComponent(filePath: string): string {
  if (LOCKFILES.includes(filePath)) return 'deps'
  return componentOf(filePath)
}

/**
 * Directories trivy must not descend into. The lockfiles are the source of
 * truth for the dependencies, so `node_modules` would only repeat them, along
 * with the package manifests and test fixtures of third-party code. `dist` is
 * Vite's build output, `src-tauri/target` Cargo's, and `src-tauri/gen` the
 * Android and Xcode projects `tauri android|ios init` generate: none of them is
 * code the project maintains.
 */
export const TRIVY_SKIP_DIRS = 'node_modules,private,dist,src-tauri/target,src-tauri/gen'

/** Trivy's ignore file, when the project ships one (see `security/.trivyignore.yaml`). */
const TRIVY_IGNORE_FILE = 'security/.trivyignore.yaml'

/** `--ignorefile` for trivy-fs, when the project ships the file. */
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
      // Trivy leaves devDependencies out of a pnpm lockfile by default. Here they
      // are the toolchain that builds and bundles the app (Vite, the Tauri CLI,
      // ESLint, TypeScript), and what `pnpm audit` reports on too.
      '--include-dev-deps',
      '--format',
      'json',
      '--output',
      report,
      '--skip-dirs',
      TRIVY_SKIP_DIRS,
      ...trivyIgnoreArgs(projectRoot),
      '.',
    ]
  },
  noReportHint() {
    return (
      'trivy-fs reads pnpm-lock.yaml and src-tauri/Cargo.lock: run `pnpm install` first if ' +
      'the project has no pnpm-lock.yaml, ' +
      'and check that Docker can pull aquasec/trivy and reach its vulnerability database.'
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

// ── Registry ──────────────────────────────────────────────────────────────────

// No bandit (the project has no Python) and no trivy-image (it builds no
// container image: the native apps are built by EAS).
export const ALL_ADAPTERS: Record<string, Adapter> = {
  semgrep: semgrepAdapter,
  'trivy-fs': trivyFsAdapter,
}

export const DEFAULT_ADAPTERS = ['semgrep', 'trivy-fs']

// Re-export for convenience
export { parseSeverity }
