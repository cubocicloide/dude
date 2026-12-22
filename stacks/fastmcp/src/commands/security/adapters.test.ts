import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'pathe'
import { describe, expect, it } from 'vitest'
import { adapterOpts, banditAdapter, trivyFsAdapter, trivyImageAdapter } from './adapters'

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
        targetImage: 'private/security-images/fastmcp.tar',
      })
      expect(cmd.slice(-2)).toEqual(['--input', '/src/private/security-images/fastmcp.tar'])
      expect(cmd.join(' ')).not.toContain('docker.sock')
    })

    it('mounts the directory of an archive outside the project, read-only', () => {
      const cmd = trivyImageAdapter.buildCommand(ROOT, RUN, {
        ...OPTS,
        targetImage: '/tmp/images/fastmcp.tar',
      })
      expect(cmd).toContain('/tmp/images:/image:ro')
      expect(cmd.slice(-2)).toEqual(['--input', '/image/fastmcp.tar'])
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
