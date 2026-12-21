// Merges the result files of every combination into one report per stack:
// <out-dir>/<stack>.md (the issue body) and <out-dir>/<stack>.json ({ stack, items }).
//
//   node scripts/template-health/report.mjs <out-dir> <result.json>…
//
// RUN_URL (the workflow run) goes into the report; without it, a local note.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { aggregate, itemCount, renderReport } from './lib.mjs'

const [outDir, ...files] = process.argv.slice(2)
if (!outDir || files.length === 0) {
  process.stderr.write('usage: report.mjs <out-dir> <result.json>…\n')
  process.exit(2)
}

const byStack = new Map()
for (const file of files) {
  const result = JSON.parse(readFileSync(file, 'utf8'))
  byStack.set(result.stack, [...(byStack.get(result.stack) ?? []), result])
}

const meta = {
  runUrl: process.env.RUN_URL || 'about:blank',
  date: new Date().toISOString().slice(0, 10),
}

mkdirSync(outDir, { recursive: true })
for (const [stack, results] of [...byStack].sort(([a], [b]) => a.localeCompare(b))) {
  results.sort((a, b) => a.label.localeCompare(b.label))
  const summary = aggregate(results)
  writeFileSync(join(outDir, `${stack}.md`), renderReport(stack, summary, meta))
  writeFileSync(
    join(outDir, `${stack}.json`),
    JSON.stringify({ stack, items: itemCount(summary) }) + '\n',
  )
  process.stdout.write(
    `[template-health] ${stack}: ${summary.updates.length} updates, ` +
      `${summary.vulnerabilities.length} vulnerable packages, ${summary.findings.length} findings\n`,
  )
}
