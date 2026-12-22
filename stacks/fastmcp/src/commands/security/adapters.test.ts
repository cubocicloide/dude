import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'pathe'
import { describe, expect, it } from 'vitest'
import { trivyFsAdapter, trivyImageAdapter } from './adapters'

const OPTS = { cachePrefix: 'myproj' }

describe('trivy command lines', () => {
  const ROOT = '/abs/project'
  const RUN = '/abs/project/.dude/sec-run'

  it('trivy-fs skips .terraform, so vendored provider and module code is not scanned', () => {
    const cmd = trivyFsAdapter.buildCommand(ROOT, RUN, OPTS)
    const idx = cmd.indexOf('--skip-dirs')
    expect(cmd[idx + 1]?.split(',')).toEqual(
      expect.arrayContaining(['private', '.venv', '.terraform']),
    )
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
})
