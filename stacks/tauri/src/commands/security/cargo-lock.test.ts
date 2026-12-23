import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'pathe'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { type RunCommand, ensureCargoLock } from './cargo-lock'

let root: string
let tauriDir: string

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'dude-tauri-cargo-lock-'))
  tauriDir = path.join(root, 'src-tauri')
  mkdirSync(tauriDir)
  writeFileSync(path.join(tauriDir, 'Cargo.toml'), '[package]\nname = "app"\n')
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('ensureCargoLock', () => {
  it('leaves an existing Cargo.lock alone', () => {
    writeFileSync(path.join(tauriDir, 'Cargo.lock'), 'version = 4\n')
    const calls: string[][] = []
    const run: RunCommand = (cmd, args) => {
      calls.push([cmd, ...args])
      return { ok: true, output: '' }
    }
    expect(ensureCargoLock(root, run)).toBe('present')
    expect(calls).toEqual([])
  })

  it('runs cargo generate-lockfile in src-tauri/ when it is missing', () => {
    const run: RunCommand = (cmd, args, cwd) => {
      expect([cmd, ...args]).toEqual(['cargo', 'generate-lockfile'])
      expect(cwd).toBe(tauriDir)
      writeFileSync(path.join(cwd, 'Cargo.lock'), 'version = 4\n')
      return { ok: true, output: '' }
    }
    expect(ensureCargoLock(root, run)).toBe('generated')
  })

  it('does not run cargo when there is no src-tauri/Cargo.toml', () => {
    rmSync(path.join(tauriDir, 'Cargo.toml'))
    const calls: string[][] = []
    const run: RunCommand = (cmd, args) => {
      calls.push([cmd, ...args])
      return { ok: true, output: '' }
    }
    expect(ensureCargoLock(root, run)).toBe('no-crate')
    expect(calls).toEqual([])
  })

  it("reports cargo's last line when generating fails", () => {
    const run: RunCommand = () => ({
      ok: false,
      output: 'error: failed to parse manifest\n  feature `edition2024` is required',
    })
    expect(ensureCargoLock(root, run)).toEqual({
      missing: '`cargo generate-lockfile` failed: feature `edition2024` is required',
    })
  })

  it('points at dude doctor when cargo is not there at all', () => {
    const run: RunCommand = () => ({ ok: false, output: '' })
    expect(ensureCargoLock(root, run)).toEqual({
      missing: '`cargo generate-lockfile` failed: is Rust installed? (`dude doctor`)',
    })
  })
})
