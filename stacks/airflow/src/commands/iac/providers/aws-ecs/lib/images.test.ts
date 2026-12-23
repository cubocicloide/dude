import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'pathe'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { resolveTag } from './images.js'

/** A throwaway git repository with one commit. */
function repo(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'dude-ecs-tag-'))
  const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' })
  git('init', '-q')
  writeFileSync(path.join(dir, 'app.txt'), 'one\n')
  git('add', '.')
  git('-c', 'user.name=t', '-c', 'user.email=t@example.com', 'commit', '-q', '-m', 'init')
  return dir
}

function head(dir: string): string {
  return execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: dir }).toString().trim()
}

describe('resolveTag', () => {
  let dir: string
  beforeEach(() => {
    dir = repo()
  })
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true })
  })

  it('is the short SHA on a clean tree', () => {
    expect(resolveTag(dir, {})).toBe(head(dir))
  })

  it('gives each uncommitted state its own tag, so immutable ECR repos accept every ship', () => {
    writeFileSync(path.join(dir, 'app.txt'), 'two\n')
    const first = resolveTag(dir, {})
    expect(first).toMatch(new RegExp(`^${head(dir)}-dirty-[0-9a-f]{8}$`))
    // The same state resolves to the same tag (and is refused as already pushed)…
    expect(resolveTag(dir, {})).toBe(first)
    // …while any further edit, or a new file, moves it.
    writeFileSync(path.join(dir, 'app.txt'), 'three\n')
    const second = resolveTag(dir, {})
    expect(second).not.toBe(first)
    writeFileSync(path.join(dir, 'new.txt'), 'x\n')
    expect(resolveTag(dir, {})).not.toBe(second)
  })

  it('takes an explicit --tag as given, and rejects an invalid one', () => {
    expect(resolveTag(dir, { tag: 'v1.2.3' })).toBe('v1.2.3')
    expect(resolveTag(dir, { tag: 'bad tag' })).toBeNull()
  })
})
