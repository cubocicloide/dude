import { beforeEach, describe, expect, it, vi } from 'vitest'

// Mock child_process before importing the module under test.
const { spawnSync } = vi.hoisted(() => ({ spawnSync: vi.fn() }))
vi.mock('node:child_process', () => ({ spawnSync }))

import { upCommand } from './index'

beforeEach(() => {
  spawnSync.mockReset()
  spawnSync.mockReturnValue({ status: 0 })
  vi.spyOn(process, 'exit').mockImplementation((() => undefined) as never)
})

/** The arguments `dude up` passed to `docker`. */
async function dockerArgs(args: Record<string, unknown>): Promise<string[]> {
  await upCommand.run!({ args } as never)
  expect(spawnSync).toHaveBeenCalledTimes(1)
  return spawnSync.mock.calls[0]![1] as string[]
}

describe('up', () => {
  it('starts the services in the background', async () => {
    expect(await dockerArgs({})).toEqual(['compose', 'up', '-d'])
  })

  // #299: --build used to stay attached to the logs, and Ctrl-C stopped the stack.
  it('rebuilds the images first with --build, still in the background', async () => {
    expect(await dockerArgs({ build: true })).toEqual(['compose', 'up', '--build', '-d'])
  })
})
