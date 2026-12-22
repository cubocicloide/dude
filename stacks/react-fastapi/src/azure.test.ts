/**
 * Integration test: what the Azure targets accept in `security/.trivyignore.yaml`.
 *
 * Drives the real `dude init` once per IaC target and checks which Azure rules
 * the scaffolded ignore file accepts, each with a statement, and that the
 * Terraform state account is created with infrastructure encryption (#253).
 * Whether trivy reports the rest is proved by scanning a scaffold; this guards
 * the per-target split, which lives in Handlebars conditionals.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { Project } from '@cubocicloide/dude/testing'

const STACK = './stacks/react-fastapi'

/** The PostgreSQL server parameters, accepted only when the project has a database. */
const POSTGRES = ['AZU-0019', 'AZU-0021', 'AZU-0024']
const AKS = ['AZU-0012', 'AZU-0040', 'AZU-0041', 'AZU-0057', 'AZU-0060', 'AZU-0065']
const ACA = ['AZU-0012', 'AZU-0057', 'AZU-0060']

interface Case {
  name: string
  flags: string[]
  /** The Azure rules the ignore file accepts. */
  accepted: string[]
}

const CASES: Case[] = [
  {
    name: 'azure-aks',
    flags: ['--database', 'postgres', '--iac', 'azure-aks'],
    accepted: [...AKS, ...POSTGRES],
  },
  { name: 'azure-aks-no-db', flags: ['--iac', 'azure-aks'], accepted: AKS },
  {
    name: 'azure-aca',
    flags: ['--database', 'postgres', '--iac', 'azure-aca'],
    accepted: [...ACA, ...POSTGRES],
  },
  { name: 'aws-eks', flags: ['--database', 'postgres', '--iac', 'aws-eks'], accepted: [] },
]

interface Entry {
  id: string
  paths?: string[]
  statement?: string
}

describe.each(CASES)('$name', ({ name, flags, accepted }) => {
  let project: Project

  beforeAll(() => {
    project = Project.scaffold({
      stack: STACK,
      prefix: `dude-${name}-`,
      flags: ['--yes', ...flags],
    })
  }, 60_000)

  afterAll(() => project.cleanup())

  it('accepts exactly its Azure rules, each with a statement', () => {
    const ignore = parse(project.readFile('security/.trivyignore.yaml')) as {
      misconfigurations: Entry[]
    }
    const azure = ignore.misconfigurations.filter((e) => e.id.startsWith('AZU-'))
    expect(azure.map((e) => e.id).sort()).toEqual([...accepted].sort())
    for (const entry of azure) {
      expect(entry.statement?.trim(), `${entry.id} needs a statement`).toBeTruthy()
      expect(entry.paths?.length, `${entry.id} needs its paths`).toBeGreaterThan(0)
    }
  })

  it.runIf(name.startsWith('azure-'))(
    'creates the state account with infrastructure encryption',
    () => {
      expect(project.readFile('iac/terraform/bootstrap/main.tf')).toMatch(
        /infrastructure_encryption_enabled\s*=\s*true/,
      )
    },
  )
})
