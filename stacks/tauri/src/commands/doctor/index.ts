import { existsSync, readFileSync } from 'node:fs'
import path from 'pathe'
import type { StackCommandDef } from '@cubocicloide/dude'
import { capture, isAvailable, localBin } from '../_exec.js'
import {
  ANDROID_TARGETS,
  IOS_TARGETS,
  androidSdkRoot,
  installedRustTargets,
  isDesktopOnly,
} from '../_mobile.js'

interface CheckRow {
  label: string
  ok: boolean
  detail: string
  required: boolean
}

function row(label: string, ok: boolean, detail: string, required = true): CheckRow {
  return { label, ok, detail, required }
}

/**
 * The Node versions the frontend toolchain supports: Vite 8 and
 * @vitejs/plugin-react 6 declare `^20.19.0 || >=22.12.0`, ESLint 10
 * `^20.19.0 || ^22.13.0 || >=24`. This is where the two ranges overlap.
 */
export function isSupportedNode(version: string): boolean {
  const [major = 0, minor = 0] = version.split('.').map(Number)
  return (major === 20 && minor >= 19) || (major === 22 && minor >= 13) || major >= 24
}

/** The `rust-version` a Cargo.toml declares, if any. */
export function declaredRustVersion(cargoToml: string): string | undefined {
  return /^\s*rust-version\s*=\s*"([^"]+)"/m.exec(cargoToml)?.[1]
}

/** Whether `rustc --version` output (`rustc 1.92.0 (…)`) is at least `minimum` (`1.92`). */
export function isRustcAtLeast(rustcVersion: string, minimum: string): boolean {
  const have = /(\d+)\.(\d+)\.(\d+)/.exec(rustcVersion)
  if (have == null) return false
  const got = have.slice(1).map(Number)
  const want = minimum.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    const a = got[i] ?? 0
    const b = want[i] ?? 0
    if (a !== b) return a > b
  }
  return true
}

export const doctorCommand: StackCommandDef = {
  description: 'Verify the desktop toolchain: Node, Rust, Tauri CLI and platform prerequisites.',
  args: {
    mobile: {
      type: 'boolean',
      description:
        'Check what Android and iOS need too. Done anyway unless the project is desktop only.',
      default: false,
    },
  },
  async run({ projectRoot, args }) {
    const mobile = Boolean(args.mobile) || !isDesktopOnly(projectRoot)
    const rows: CheckRow[] = []

    // ── Node ──────────────────────────────────────────────────────────────────
    rows.push(
      row(
        'Node.js ^20.19, ^22.13 or ≥ 24',
        isSupportedNode(process.versions.node),
        `v${process.versions.node}`,
      ),
    )

    // ── Rust toolchain ────────────────────────────────────────────────────────
    const rustc = capture('rustc', ['--version'])
    const cargoToml = path.join(projectRoot, 'src-tauri', 'Cargo.toml')
    const minRust = existsSync(cargoToml)
      ? declaredRustVersion(readFileSync(cargoToml, 'utf8'))
      : undefined
    if (rustc == null) {
      rows.push(row('rustc', false, 'not found — install from https://rustup.rs'))
    } else if (minRust != null) {
      const recent = isRustcAtLeast(rustc, minRust)
      rows.push(
        row(
          `rustc ≥ ${minRust}`,
          recent,
          recent
            ? rustc
            : `${rustc} — older than rust-version in src-tauri/Cargo.toml; run \`rustup update\``,
        ),
      )
    } else {
      rows.push(row('rustc', true, rustc))
    }
    const cargo = capture('cargo', ['--version'])
    rows.push(
      row('cargo', cargo != null, cargo ?? 'not found — install from https://rustup.rs'),
    )

    // ── Project dependencies / Tauri CLI ─────────────────────────────────────
    const depsInstalled = existsSync(path.join(projectRoot, 'node_modules'))
    rows.push(
      row(
        'project dependencies',
        depsInstalled,
        depsInstalled ? 'node_modules/ present' : 'missing — run `pnpm install`',
      ),
    )
    const tauriBin = localBin(projectRoot, 'tauri')
    rows.push(
      row(
        'Tauri CLI (local)',
        tauriBin != null,
        tauriBin ?? 'missing — run `pnpm install` (ships as a devDependency)',
      ),
    )

    // ── Platform-specific prerequisites ──────────────────────────────────────
    if (process.platform === 'darwin') {
      const xcode = capture('xcode-select', ['-p'])
      rows.push(
        row(
          'Xcode Command Line Tools',
          xcode != null,
          xcode ?? 'missing — run `xcode-select --install`',
        ),
      )
    } else if (process.platform === 'linux') {
      const pkgConfig = isAvailable('pkg-config')
      rows.push(
        row(
          'pkg-config (webkit2gtk deps)',
          pkgConfig,
          pkgConfig
            ? 'found'
            : 'missing — see https://tauri.app/start/prerequisites/ for your distro',
          false,
        ),
      )
    }

    // ── Optional tooling ──────────────────────────────────────────────────────
    rows.push(
      row(
        'Docker (only for `dude docs`)',
        isAvailable('docker'),
        isAvailable('docker') ? 'found' : 'not found — docs preview unavailable',
        false,
      ),
    )

    // ── Mobile prerequisites (optional — only for `dude android|ios *`) ──────
    if (mobile) {
      const rustTargets = installedRustTargets()

      const sdk = androidSdkRoot()
      rows.push(
        row(
          'Android SDK (mobile)',
          sdk != null,
          sdk ?? 'ANDROID_HOME not set — see https://tauri.app/start/prerequisites/#android',
          false,
        ),
      )
      rows.push(
        row(
          'Android NDK (mobile)',
          process.env.NDK_HOME != null,
          process.env.NDK_HOME ?? 'NDK_HOME not set — install the NDK via Android Studio',
          false,
        ),
      )
      rows.push(
        row(
          'Java runtime (mobile)',
          isAvailable('java'),
          capture('java', ['--version'])?.split('\n')[0] ?? 'not found — ships with Android Studio',
          false,
        ),
      )
      rows.push(
        row(
          'Rust Android targets (mobile)',
          ANDROID_TARGETS.every((t) => rustTargets.includes(t)),
          ANDROID_TARGETS.every((t) => rustTargets.includes(t))
            ? 'installed'
            : 'missing — `dude android init` installs them',
          false,
        ),
      )

      if (process.platform === 'darwin') {
        const xcodebuild = capture('xcodebuild', ['-version'])
        rows.push(
          row(
            'Xcode (mobile iOS)',
            xcodebuild != null,
            xcodebuild?.split('\n')[0] ?? 'full Xcode required (CLT alone is not enough)',
            false,
          ),
        )
        rows.push(
          row(
            'CocoaPods (mobile iOS)',
            isAvailable('pod'),
            isAvailable('pod') ? 'found' : 'missing — `brew install cocoapods`',
            false,
          ),
        )
        rows.push(
          row(
            'Rust iOS targets (mobile)',
            IOS_TARGETS.every((t) => rustTargets.includes(t)),
            IOS_TARGETS.every((t) => rustTargets.includes(t))
              ? 'installed'
              : 'missing — `dude ios init` installs them',
            false,
          ),
        )
      }
    }

    // ── Print report ──────────────────────────────────────────────────────────
    const isTTY = process.stdout.isTTY
    const mark = (r: CheckRow) =>
      r.ok ? (isTTY ? '\x1b[32m✔\x1b[0m' : 'OK ') : r.required ? (isTTY ? '\x1b[31m✘\x1b[0m' : 'FAIL') : (isTTY ? '\x1b[33m!\x1b[0m' : 'WARN')

    process.stdout.write('\n')
    const width = Math.max(...rows.map((r) => r.label.length)) + 2
    for (const r of rows) {
      process.stdout.write(`  ${mark(r)} ${r.label.padEnd(width)} ${r.detail}\n`)
    }
    process.stdout.write('\n')

    const failed = rows.filter((r) => r.required && !r.ok)
    if (failed.length > 0) {
      process.stderr.write(`${failed.length} required prerequisite(s) missing.\n`)
      process.exit(1)
    }
    process.stdout.write('Toolchain looks good — run `dude dev` to start the app.\n')
  },
}
