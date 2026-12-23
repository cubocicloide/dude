import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'pathe'

/** How `ensureCargoLock` runs a command: injectable, so tests need no cargo. */
export type RunCommand = (
  cmd: string,
  args: string[],
  cwd: string,
) => { ok: boolean; output: string }

const runCommand: RunCommand = (cmd, args, cwd) => {
  const r = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: process.platform === 'win32',
  })
  return {
    ok: r.error == null && r.status === 0,
    output: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim(),
  }
}

export type CargoLockState = 'present' | 'generated' | 'no-crate' | { missing: string }

/**
 * trivy-fs reads the Rust dependencies from `src-tauri/Cargo.lock`, which Cargo
 * writes on the first build: a fresh scaffold has none. Without it trivy reports
 * no Rust dependency at all, which would read as "nothing to fix" and let
 * `dude security accept` prune every Cargo finding from the baseline. So the
 * lockfile is generated when it is missing (`cargo generate-lockfile`, which
 * resolves without building), and the reason is returned when that fails. A
 * project with no `src-tauri/Cargo.toml` has no Rust tree to lock: `no-crate`.
 */
export function ensureCargoLock(projectRoot: string, run: RunCommand = runCommand): CargoLockState {
  const tauriDir = path.join(projectRoot, 'src-tauri')
  if (!existsSync(path.join(tauriDir, 'Cargo.toml'))) return 'no-crate'
  if (existsSync(path.join(tauriDir, 'Cargo.lock'))) return 'present'
  const r = run('cargo', ['generate-lockfile'], tauriDir)
  if (r.ok && existsSync(path.join(tauriDir, 'Cargo.lock'))) return 'generated'
  const lastLine = r.output.split('\n').at(-1)?.trim()
  return {
    missing: lastLine
      ? `\`cargo generate-lockfile\` failed: ${lastLine}`
      : '`cargo generate-lockfile` failed: is Rust installed? (`dude doctor`)',
  }
}
