import { describe, expect, it, vi } from 'vitest'

// Any real prompt would hang the test; a hidden variable must never reach one.
vi.mock('@clack/prompts', () => {
  const fail = () => {
    throw new Error('prompted')
  }
  return { text: fail, confirm: fail, select: fail, isCancel: () => false, cancel: fail }
})

const { promptVariables } = await import('./prompts.js')

describe('promptVariables — hidden variables', () => {
  it('never prompts a hidden variable, even interactively, and applies its default', async () => {
    const answers = await promptVariables([
      { name: 'celery', type: 'boolean', hidden: true, default: false },
      { name: 'legacy', type: 'string', hidden: true },
    ])
    expect(answers).toEqual({ celery: false })
  })

  it('still honours a flag override for a hidden variable', async () => {
    const answers = await promptVariables(
      [{ name: 'celery', type: 'boolean', hidden: true, default: false }],
      { overrides: { celery: true } },
    )
    expect(answers).toEqual({ celery: true })
  })
})
