// Keeps one open issue per stack in step with its report (report.mjs's output):
// updates the issue in place, opens it when there is none, closes it when the
// report lists nothing. The issue is found by the marker in its body, not by its
// title, so a maintainer may retitle it.
//
//   GH_TOKEN=… GITHUB_REPOSITORY=owner/repo node scripts/template-health/publish.mjs <report-dir>
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MARKER } from './lib.mjs'

const dir = process.argv[2]
const repo = process.env.GITHUB_REPOSITORY
if (!dir || !repo) {
  process.stderr.write('usage: GITHUB_REPOSITORY=owner/repo publish.mjs <report-dir>\n')
  process.exit(2)
}

function gh(...args) {
  return execFileSync('gh', [...args, '--repo', repo], { encoding: 'utf8' })
}

for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const { stack, items } = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  const bodyFile = join(dir, `${stack}.md`)
  const open = JSON.parse(
    gh('issue', 'list', '--state', 'open', '--label', `stack:${stack}`, '--limit', '200',
      '--json', 'number,body'),
  ).find((issue) => issue.body.includes(MARKER(stack)))

  if (items === 0) {
    if (open) {
      gh('issue', 'close', String(open.number), '--comment',
        `Nothing left to report: ${process.env.RUN_URL ?? 'latest run'}.`)
      process.stdout.write(`[template-health] ${stack}: closed #${open.number}\n`)
    } else {
      process.stdout.write(`[template-health] ${stack}: nothing to report\n`)
    }
  } else if (open) {
    gh('issue', 'edit', String(open.number), '--body-file', bodyFile)
    process.stdout.write(`[template-health] ${stack}: updated #${open.number}\n`)
  } else {
    const url = gh('issue', 'create', '--title', `Template health: ${stack}`, '--body-file',
      bodyFile, '--label', 'dependencies', '--label', `stack:${stack}`).trim()
    process.stdout.write(`[template-health] ${stack}: opened ${url}\n`)
  }
}
