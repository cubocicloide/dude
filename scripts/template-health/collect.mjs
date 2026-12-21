// Gathers what scan.sh found in one scaffolded combination into one result file:
// Renovate's updates and the security findings, each traced back to its template.
//
//   node scripts/template-health/collect.mjs --stack react-django --label celery \
//     --flags="--database postgres …" --overlays "base postgres …" \
//     --renovate renovate.log --code code.json \
//     --image backend/Dockerfile.prod=image-backend.json --out result.json
//
// Exits 2 when a report is missing or unreadable: a check that produced nothing
// must not look like a check that found nothing.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { parseFindings, parseRenovateLog, templateFor } from './lib.mjs'

const { values: args } = parseArgs({
  options: {
    stack: { type: 'string' },
    label: { type: 'string' },
    flags: { type: 'string', default: '' },
    overlays: { type: 'string' },
    renovate: { type: 'string' },
    code: { type: 'string' },
    image: { type: 'string', multiple: true, default: [] },
    out: { type: 'string' },
  },
})

function fail(message) {
  process.stderr.write(`[template-health] ${message}\n`)
  process.exit(2)
}

for (const name of ['stack', 'label', 'overlays', 'renovate', 'code', 'out']) {
  if (!args[name]) fail(`--${name} is required`)
}

function read(path) {
  if (!existsSync(path)) fail(`no report at ${path}`)
  return readFileSync(path, 'utf8')
}

function readJson(path) {
  try {
    return JSON.parse(read(path))
  } catch (err) {
    fail(`${path} is not JSON: ${err.message}`)
  }
}

const root = new URL('../..', import.meta.url).pathname
const templates = join(root, 'stacks', args.stack, 'templates')
const overlays = args.overlays.split(/\s+/).filter(Boolean)
for (const overlay of overlays) {
  if (!existsSync(join(templates, overlay))) fail(`no overlay ${args.stack}/templates/${overlay}`)
}
const exists = (rel) => existsSync(join(templates, rel))
const trace = (item) => ({ ...item, template: templateFor(item.file, overlays, exists) })

let updates
try {
  updates = parseRenovateLog(read(args.renovate))
} catch (err) {
  fail(err.message)
}

const findings = parseFindings(readJson(args.code))
for (const spec of args.image) {
  const [dockerfile, path] = spec.split('=')
  if (!dockerfile || !path) fail(`--image wants <dockerfile>=<findings.json>, got ${spec}`)
  findings.push(...parseFindings(readJson(path), dockerfile))
}

const result = {
  stack: args.stack,
  label: args.label,
  flags: args.flags,
  updates: updates.map(trace),
  findings: findings.map(trace),
}
writeFileSync(args.out, JSON.stringify(result, null, 2) + '\n')
process.stdout.write(
  `[template-health] ${args.stack} (${args.label}): ${result.updates.length} updates, ` +
    `${result.findings.length} findings → ${args.out}\n`,
)
