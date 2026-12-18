import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { loadEnvFile, writeEnvKey } from './env.js'

const tempDirs: string[] = []

function makeTempEnvPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'openfort-cli-env-'))
  tempDirs.push(dir)
  return join(dir, 'credentials')
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) rmSync(dir, { recursive: true, force: true })
  }
})

describe('writeEnvKey', () => {
  it('writes and updates credentials with owner-only permissions', () => {
    const envPath = makeTempEnvPath()
    const keyValue = ['pk', 'test', '00000000-0000-4000-8000-000000000000'].join('_')
    const base64Value = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A+test/value=='

    writeEnvKey(envPath, 'OPENFORT_PUBLISHABLE_KEY', keyValue)
    writeEnvKey(envPath, 'OPENFORT_WALLET_PUBLIC_KEY', base64Value)

    const entries = loadEnvFile(envPath)
    expect(entries.get('OPENFORT_PUBLISHABLE_KEY')).toBe(keyValue)
    expect(entries.get('OPENFORT_WALLET_PUBLIC_KEY')).toBe(base64Value)
    expect(statSync(envPath).mode & 0o777).toBe(0o600)
  })

  it('rejects newline and control character injection in values', () => {
    const envPath = makeTempEnvPath()
    expect(() => writeEnvKey(envPath, 'OPENFORT_PROJECT_ID', 'prj_123\nINJECTED=1')).toThrow(
      /disallowed characters/,
    )
    expect(() => writeEnvKey(envPath, 'OPENFORT_PROJECT_ID', 'prj_123\rINJECTED=1')).toThrow(
      /disallowed characters/,
    )
    expect(() => writeEnvKey(envPath, 'OPENFORT_PROJECT_ID', 'prj_123\0extra')).toThrow(
      /disallowed characters/,
    )
    expect(() => writeEnvKey(envPath, 'OPENFORT_PROJECT_ID', 'has space')).toThrow(
      /disallowed characters/,
    )
  })

  it('rejects empty, oversized, or invalid keys and values', () => {
    const envPath = makeTempEnvPath()
    expect(() => writeEnvKey(envPath, 'OPENFORT_PROJECT_ID', '')).toThrow(/between 1 and/)
    expect(() => writeEnvKey(envPath, 'OPENFORT_PROJECT_ID', 'a'.repeat(8193))).toThrow(
      /between 1 and/,
    )
    expect(() => writeEnvKey(envPath, '1BAD_KEY', 'valid')).toThrow(/uppercase ASCII letter/)
    expect(() => writeEnvKey(envPath, 'bad_key', 'valid')).toThrow(/disallowed characters/)
  })
})
