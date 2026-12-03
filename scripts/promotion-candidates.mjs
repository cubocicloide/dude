// Lists the publishable workspace packages whose `next` dist-tag is newer than
// `latest`, one `<name> <next> <latest>` line each — the input of
// `make promote-all`. Read-only: it only queries the public registry.
//
// A package is skipped (with a note on stderr) when it is private, unpublished,
// has no `next`, or its `next` is not strictly newer than `latest`, so a stale
// candidate can never roll the stable channel back.
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname

function parse(version) {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?/.exec(version ?? '')
  if (!match) return null
  return { core: match.slice(1, 4).map(Number), pre: match[4] ?? null }
}

// Semver precedence, enough for dist-tag comparisons: core first, then a
// release outranks any prerelease, then prerelease identifiers compared in order.
function newer(a, b) {
  const x = parse(a)
  const y = parse(b)
  if (!x) return false
  if (!y) return true
  for (let i = 0; i < 3; i++) if (x.core[i] !== y.core[i]) return x.core[i] > y.core[i]
  if (x.pre === y.pre) return false
  if (x.pre === null) return true
  if (y.pre === null) return false
  const xs = x.pre.split('.')
  const ys = y.pre.split('.')
  for (let i = 0; i < Math.max(xs.length, ys.length); i++) {
    if (xs[i] === undefined) return false
    if (ys[i] === undefined) return true
    const xn = /^\d+$/.test(xs[i])
    const yn = /^\d+$/.test(ys[i])
    if (xn && yn && Number(xs[i]) !== Number(ys[i])) return Number(xs[i]) > Number(ys[i])
    if (xn !== yn) return yn
    if (xs[i] !== ys[i]) return xs[i] > ys[i]
  }
  return false
}

function distTags(name) {
  try {
    const out = execFileSync('npm', ['view', name, 'dist-tags', '--json'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
    return JSON.parse(out || '{}')
  } catch {
    return null
  }
}

for (const group of ['packages', 'stacks']) {
  const dir = join(root, group)
  if (!existsSync(dir)) continue
  for (const entry of readdirSync(dir).sort()) {
    const manifest = join(dir, entry, 'package.json')
    if (!existsSync(manifest)) continue
    const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
    if (pkg.private || !pkg.name) continue
    const tags = distTags(pkg.name)
    if (!tags) {
      process.stderr.write(`  -  ${pkg.name}: not published, skipped\n`)
      continue
    }
    if (!tags.next) {
      process.stderr.write(`  -  ${pkg.name}: no \`next\` dist-tag, skipped\n`)
      continue
    }
    if (!newer(tags.next, tags.latest)) {
      process.stderr.write(
        `  -  ${pkg.name}: \`next\` (${tags.next}) is not newer than \`latest\` (${tags.latest ?? 'none'}), skipped\n`,
      )
      continue
    }
    process.stdout.write(`${pkg.name} ${tags.next} ${tags.latest ?? 'none'}\n`)
  }
}
