// The pure half of the template-health check (.github/workflows/template-health.yml):
// read what Renovate and `dude security scan` found in a scaffolded project, trace
// each item back to the template file it came from, and render one report per stack.
// The scripts beside it (collect, report, publish) only do I/O around these.

export const SEVERITIES = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'INFO', 'UNKNOWN']

/** Severities a report lists one by one; the others are only counted. */
export const LISTED = new Set(['CRITICAL', 'HIGH', 'MEDIUM'])

const UPDATE_TYPES = ['major', 'minor', 'patch']

export const MARKER = (stack) => `<!-- template-health:${stack} -->`

/** GitHub refuses an issue body over 65 536 characters. */
export const MAX_BODY = 60000

function rank(severity) {
  const i = SEVERITIES.indexOf(severity)
  return i === -1 ? SEVERITIES.length : i
}

// ── Renovate ──────────────────────────────────────────────────────────────────

/**
 * The updates Renovate proposes, from its JSON log (`LOG_FORMAT=json`,
 * `LOG_LEVEL=debug`, `--platform=local`). Only changes to what the files say:
 * an update the declared range already allows (a lockfile update) reaches every
 * new project by itself. dude's own pins (`@cubocicloide/*`) are left out: they
 * name the build under test.
 */
export function parseRenovateLog(text) {
  let packageFiles = null
  for (const line of text.split('\n')) {
    if (!line.startsWith('{')) continue
    let entry
    try {
      entry = JSON.parse(line)
    } catch {
      continue
    }
    if (entry.msg === 'packageFiles with updates') packageFiles = entry.config
  }
  if (packageFiles === null) {
    throw new Error('the Renovate log has no "packageFiles with updates" entry: the lookup did not run')
  }
  const updates = []
  for (const [manager, files] of Object.entries(packageFiles)) {
    for (const file of files ?? []) {
      for (const dep of file.deps ?? []) {
        if (!dep.depName || dep.depName.startsWith('@cubocicloide/')) continue
        for (const update of dep.updates ?? []) {
          if (!UPDATE_TYPES.includes(update.updateType)) continue
          if (update.isLockfileUpdate) continue
          if (update.newValue == null || update.newValue === dep.currentValue) continue
          updates.push({
            manager,
            file: file.packageFile,
            dep: dep.depName,
            current: dep.currentValue ?? '',
            proposed: update.newValue,
            type: update.updateType,
          })
        }
      }
    }
  }
  return updates
}

// ── Security findings ─────────────────────────────────────────────────────────

const MANIFEST_OF_LOCK = {
  'pnpm-lock.yaml': 'package.json',
  'uv.lock': 'pyproject.toml',
  'Cargo.lock': 'Cargo.toml',
}

/**
 * The findings of one `dude security scan` (its `findings.json`), each with the
 * generated file to change: a lockfile's finding belongs to its manifest, an
 * image's to the Dockerfile that built it.
 */
export function parseFindings(report, dockerfile = null) {
  return (report.findings ?? []).map((f) => {
    const extra = f.extra ?? {}
    const isDependency = typeof extra.package === 'string' && extra.package !== ''
    let source = f.file
    if (f.tool === 'trivy-image' && dockerfile) source = dockerfile
    else {
      const name = f.file.split('/').pop()
      const manifest = MANIFEST_OF_LOCK[name]
      if (manifest) source = f.file.slice(0, -name.length) + manifest
    }
    return {
      kind: isDependency ? (extra.fixed_version ? 'vulnerability' : 'unfixed') : 'finding',
      tool: f.tool,
      rule: f.rule_id,
      severity: f.severity,
      title: f.title,
      package: extra.package ?? '',
      installed: extra.installed_version ?? '',
      fixed: extra.fixed_version ?? '',
      url: extra.primary_url ?? '',
      file: source,
      line: f.line ?? 0,
    }
  })
}

// ── Back to the templates ─────────────────────────────────────────────────────

/**
 * The template paths a generated path can come from: a dot segment is shipped
 * as `_name` (or as-is), and the file itself may carry the `.hbs` suffix.
 */
export function templateCandidates(generated) {
  const segments = generated.split('/')
  let paths = [[]]
  segments.forEach((segment, i) => {
    let names =
      segment.startsWith('.') && segment.length > 1 && !segment.startsWith('..')
        ? [segment, `_${segment.slice(1)}`]
        : [segment]
    if (i === segments.length - 1) names = names.flatMap((n) => [n, `${n}.hbs`])
    paths = paths.flatMap((prefix) => names.map((n) => [...prefix, n]))
  })
  return paths.map((p) => p.join('/'))
}

/**
 * The template file a generated path came from: the last applied overlay that
 * holds it, as `<overlay>/<path>` — or null for a file the scaffold wrote itself.
 */
export function templateFor(generated, overlays, exists) {
  for (const overlay of [...overlays].reverse()) {
    for (const candidate of templateCandidates(generated)) {
      if (exists(`${overlay}/${candidate}`)) return `${overlay}/${candidate}`
    }
  }
  return null
}

// ── Report ────────────────────────────────────────────────────────────────────

function where(item) {
  return item.template ? `\`${item.template}\`` : `\`${item.file}\` (not from a template)`
}

// Backslashes first: a trailing `\` would otherwise escape the cell's closing `|`.
function cell(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\|/g, '\\|')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * One stack's results, merged across its combinations: the same item seen in
 * several combinations is listed once.
 */
export function aggregate(results) {
  const updates = new Map()
  const vulnerabilities = new Map()
  const findings = new Map()
  // Counted, not listed: keyed like the rest, so what several combinations share
  // (a base image, a template file) counts once.
  const unfixed = new Map()
  const low = new Set()
  const combinations = []
  for (const result of results) {
    combinations.push({ label: result.label, flags: result.flags })
    for (const u of result.updates) {
      const key = [u.template ?? u.file, u.dep, u.proposed].join('|')
      if (!updates.has(key)) updates.set(key, u)
    }
    for (const f of result.findings) {
      const place = f.template ?? f.file
      if (f.kind === 'unfixed') {
        unfixed.set([place, f.tool, f.rule, f.package].join('|'), f.severity)
        continue
      }
      if (!LISTED.has(f.severity)) {
        low.add([place, f.tool, f.rule, f.package].join('|'))
        continue
      }
      if (f.kind === 'vulnerability') {
        const key = [place, f.package].join('|')
        const v = vulnerabilities.get(key) ?? {
          ...f,
          ids: new Set(),
          installedAll: new Set(),
          fixedAll: new Set(),
        }
        v.ids.add(f.rule)
        v.installedAll.add(f.installed)
        v.fixedAll.add(f.fixed)
        if (rank(f.severity) < rank(v.severity)) v.severity = f.severity
        vulnerabilities.set(key, v)
      } else {
        const key = [place, f.tool, f.rule].join('|')
        const g = findings.get(key) ?? { ...f, lines: new Set() }
        if (f.line) g.lines.add(f.line)
        findings.set(key, g)
      }
    }
  }
  const bySeverity = (a, b) => rank(a.severity) - rank(b.severity)
  const byPlace = (a, b) => (a.template ?? a.file).localeCompare(b.template ?? b.file)
  return {
    combinations,
    updates: [...updates.values()].sort(
      (a, b) =>
        UPDATE_TYPES.indexOf(a.type) - UPDATE_TYPES.indexOf(b.type) ||
        byPlace(a, b) ||
        a.dep.localeCompare(b.dep),
    ),
    vulnerabilities: [...vulnerabilities.values()].sort(
      (a, b) => bySeverity(a, b) || byPlace(a, b) || a.package.localeCompare(b.package),
    ),
    findings: [...findings.values()].sort(
      (a, b) => bySeverity(a, b) || byPlace(a, b) || a.rule.localeCompare(b.rule),
    ),
    unlisted: {
      unfixed: Object.fromEntries(
        SEVERITIES.map((s) => [s, [...unfixed.values()].filter((v) => v === s).length]).filter(
          ([, n]) => n > 0,
        ),
      ),
      low: low.size,
    },
  }
}

/** How many items the report lists: zero means there is nothing to act on. */
export function itemCount(summary) {
  return summary.updates.length + summary.vulnerabilities.length + summary.findings.length
}

function table(header, rows, limit) {
  if (rows.length === 0) return ['None.', '']
  const shown = rows.slice(0, limit)
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${header.map(() => '---').join(' | ')} |`,
    ...shown.map((r) => `| ${r.map(cell).join(' | ')} |`),
  ]
  if (rows.length > shown.length) {
    lines.push('', `…and ${rows.length - shown.length} more, in the workflow run's artifacts.`)
  }
  return [...lines, '']
}

function list(values, max = 3) {
  const all = [...values].filter(Boolean)
  return all.length > max ? `${all.slice(0, max).join(', ')} +${all.length - max}` : all.join(', ')
}

function renderWith(stack, summary, meta, limit) {
  const { combinations, updates, vulnerabilities, findings, unlisted } = summary
  const out = [
    MARKER(stack),
    `What \`dude init\` generates today for **${stack}**, checked by the ` +
      `[template-health workflow](${meta.runUrl}) on ${meta.date}. ` +
      `Each item names the template file to change, under \`stacks/${stack}/templates/\`; ` +
      'how to act on it: CONTRIBUTING.md, "Template health".',
    '',
    'Combinations scaffolded:',
    '',
    ...combinations.map((c) => `- ${c.label}: \`dude init ${c.flags}\``),
    '',
    `## Updates (${updates.length})`,
    '',
    'Versions outside what the templates declare: a project scaffolded today does not get them.',
    '',
    ...table(
      ['Type', 'Dependency', 'Current', 'Proposed', 'Template file'],
      updates.map((u) => [u.type, `\`${u.dep}\``, u.current, u.proposed, where(u)]),
      limit,
    ),
    `## Vulnerabilities with a fix (${vulnerabilities.length})`,
    '',
    'One row per package; the fix is a newer version of the package, or of the base image.',
    '',
    ...table(
      ['Severity', 'Package', 'Advisories', 'Installed', 'Fixed in', 'Template file'],
      vulnerabilities.map((v) => [
        v.severity,
        `\`${v.package}\``,
        list(v.ids),
        list(v.installedAll),
        list(v.fixedAll),
        where(v),
      ]),
      limit,
    ),
    `## Code and configuration findings (${findings.length})`,
    '',
    ...table(
      ['Severity', 'Rule', 'Finding', 'Tool', 'Template file', 'Lines (generated file)'],
      findings.map((f) => [
        f.severity,
        f.url ? `[${f.rule}](${f.url})` : f.rule,
        f.title,
        f.tool,
        where(f),
        [...f.lines].sort((a, b) => a - b).join(', '),
      ]),
      limit,
    ),
  ]
  const unfixed = SEVERITIES.filter((s) => unlisted.unfixed[s])
    .map((s) => `${unlisted.unfixed[s]} ${s}`)
    .join(', ')
  out.push(
    '## Not listed',
    '',
    `- Vulnerabilities with no fixed version yet: ${unfixed || 'none'}.`,
    `- LOW and INFO findings: ${unlisted.low}.`,
    '',
  )
  return out.join('\n')
}

/** The issue body for one stack, cut down to fit GitHub's limit when it must be. */
export function renderReport(stack, summary, meta) {
  for (const limit of [Infinity, 200, 100, 50, 25, 10]) {
    const body = renderWith(stack, summary, meta, limit)
    if (body.length <= MAX_BODY) return body
  }
  return renderWith(stack, summary, meta, 5)
}
