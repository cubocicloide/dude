import { describe, expect, it } from 'vitest'
import { isSupportedNode } from './index.js'

describe('isSupportedNode', () => {
  it.each(['20.19.0', '20.20.1', '22.13.0', '22.17.0', '24.0.0', '26.1.0'])('accepts %s', (v) => {
    expect(isSupportedNode(v)).toBe(true)
  })

  it.each(['18.20.0', '20.18.3', '21.7.3', '22.12.0', '23.11.0'])('rejects %s', (v) => {
    expect(isSupportedNode(v)).toBe(false)
  })
})
