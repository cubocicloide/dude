import { cpSync, existsSync, readFileSync } from 'node:fs'
import path from 'pathe'
import { capture, exec } from './_exec.js'

/** Rust targets required by `tauri android dev/build`. */
export const ANDROID_TARGETS = [
  'aarch64-linux-android',
  'armv7-linux-androideabi',
  'i686-linux-android',
  'x86_64-linux-android',
]

/** Rust targets required by `tauri ios dev/build` (device + simulators). */
export const IOS_TARGETS = ['aarch64-apple-ios', 'aarch64-apple-ios-sim', 'x86_64-apple-ios']

/** The Android SDK root, from either env var the tooling accepts. */
export function androidSdkRoot(): string | undefined {
  return process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT
}

/** Rust targets currently installed via rustup ('' when rustup is missing). */
export function installedRustTargets(): string {
  return capture('rustup', ['target', 'list', '--installed']) ?? ''
}

/**
 * Install any missing Rust cross-compilation targets (idempotent, fast when
 * everything is already present). Returns false when rustup is unavailable
 * or the install fails.
 */
export function ensureRustTargets(targets: string[], cwd: string): boolean {
  const installed = installedRustTargets()
  const missing = targets.filter((t) => !installed.includes(t))
  if (missing.length === 0) return true

  process.stdout.write(`Installing Rust targets: ${missing.join(', ')}…\n`)
  return exec('rustup', ['target', 'add', ...missing], cwd)
}

/** The overlay with what a project that targets mobile has: the release skill, the docs page. */
export const MOBILE_OVERLAY = 'mobile'

/**
 * Whether the project was scaffolded with `--mobile no` and no platform was added
 * since. A project older than the option has no answer: it has the mobile files.
 */
export function isDesktopOnly(projectRoot: string): boolean {
  for (const native of ['android', 'apple']) {
    if (existsSync(path.join(projectRoot, 'src-tauri', 'gen', native))) return false
  }
  try {
    const manifest = JSON.parse(readFileSync(path.join(projectRoot, 'dude.json'), 'utf8')) as {
      answers?: { mobile?: unknown }
    }
    return manifest.answers?.mobile === 'no'
  } catch {
    return false
  }
}

/** Copy the mobile overlay into a desktop-only project that now has a platform. */
export function addMobileFiles(projectRoot: string, stackRoot: string): void {
  // force: false — a file the project already has is never replaced.
  cpSync(path.join(stackRoot, 'templates', MOBILE_OVERLAY), projectRoot, {
    recursive: true,
    force: false,
  })
  process.stdout.write(
    '\nAdded .claude/skills/release-mobile/ and docs/docs/mobile.md. By hand:\n' +
      '  - the page in the nav of docs/mkdocs.yml: `- Mobile (iOS/Android): mobile.md`\n' +
      '  - CLAUDE.md, where it says that the project is desktop only\n',
  )
}
