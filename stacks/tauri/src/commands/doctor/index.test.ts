import { describe, expect, it } from 'vitest'
import { declaredRustVersion, isRustcAtLeast, isSupportedNode } from './index.js'

describe('isSupportedNode', () => {
  it.each(['20.19.0', '20.20.1', '22.13.0', '22.17.0', '24.0.0', '26.1.0'])('accepts %s', (v) => {
    expect(isSupportedNode(v)).toBe(true)
  })

  it.each(['18.20.0', '20.18.3', '21.7.3', '22.12.0', '23.11.0'])('rejects %s', (v) => {
    expect(isSupportedNode(v)).toBe(false)
  })
})

describe('declaredRustVersion', () => {
  it('reads rust-version from [package]', () => {
    const toml = '[package]\nname = "app"\nedition = "2024"\nrust-version = "1.92"\n'
    expect(declaredRustVersion(toml)).toBe('1.92')
  })

  it('is undefined when the manifest declares none', () => {
    expect(declaredRustVersion('[package]\nname = "app"\n')).toBeUndefined()
  })
})

describe('isRustcAtLeast', () => {
  it.each([
    ['rustc 1.92.0 (ded5c06cf 2025-12-08)', '1.92'],
    ['rustc 1.93.1 (01f6ddf75 2026-02-11)', '1.92'],
    ['rustc 2.0.0', '1.92'],
    ['rustc 1.92.1', '1.92.1'],
    ['rustc 1.95.0-nightly (abcdef012 2026-03-01)', '1.92'],
  ])('accepts %s for %s', (rustc, minimum) => {
    expect(isRustcAtLeast(rustc, minimum)).toBe(true)
  })

  it.each([
    ['rustc 1.88.0 (6b00bc388 2025-06-23)', '1.92'],
    ['rustc 1.92.0', '1.92.1'],
    ['not a version', '1.92'],
  ])('rejects %s for %s', (rustc, minimum) => {
    expect(isRustcAtLeast(rustc, minimum)).toBe(false)
  })
})
