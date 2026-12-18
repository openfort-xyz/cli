import { chmodSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { Errors } from 'incur'

const ENV_KEY_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_'
const ENV_VALUE_CHARS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~"'
const MAX_ENV_KEY_LENGTH = 128
const MAX_ENV_VALUE_LENGTH = 8192

function validateFromAlphabet(
  input: string,
  alphabet: string,
  label: string,
  maxLength: number,
): string {
  if (input.length === 0 || input.length > maxLength) {
    throw new Errors.IncurError({
      code: 'INVALID_ENV_ENTRY',
      message: `Invalid ${label}: must be between 1 and ${maxLength} characters.`,
    })
  }
  const chars: string[] = []
  for (let i = 0; i < input.length; i++) {
    const idx = alphabet.indexOf(input.charAt(i))
    if (idx === -1) {
      throw new Errors.IncurError({
        code: 'INVALID_ENV_ENTRY',
        message: `Invalid ${label}: contains disallowed characters.`,
      })
    }
    chars.push(alphabet.charAt(idx))
  }
  return chars.join('')
}

function sanitizeEnvKey(key: string): string {
  const safeKey = validateFromAlphabet(key, ENV_KEY_CHARS, 'environment key', MAX_ENV_KEY_LENGTH)
  if (!/^[A-Z]/.test(safeKey)) {
    throw new Errors.IncurError({
      code: 'INVALID_ENV_ENTRY',
      message: 'Invalid environment key: must start with an uppercase ASCII letter.',
    })
  }
  return safeKey
}

function sanitizeEnvValue(value: string): string {
  return validateFromAlphabet(value, ENV_VALUE_CHARS, 'environment value', MAX_ENV_VALUE_LENGTH)
}

export function loadEnvFile(envPath: string): Map<string, string> {
  const entries = new Map<string, string>()
  if (!existsSync(envPath)) return entries

  const content = readFileSync(envPath, 'utf-8')
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eqIndex = trimmed.indexOf('=')
    if (eqIndex === -1) continue
    const key = trimmed.slice(0, eqIndex).trim()
    const value = trimmed.slice(eqIndex + 1).trim()
    entries.set(key, value)
  }
  return entries
}

export function writeEnvKey(envPath: string, key: string, value: string) {
  const safeKey = sanitizeEnvKey(key)
  const safeValue = sanitizeEnvValue(value)

  const entries = loadEnvFile(envPath)
  entries.set(safeKey, safeValue)

  const lines: string[] = []
  for (const [k, v] of entries) {
    lines.push(`${k}=${v}`)
  }

  // Write to a sibling temp file and rename so a crash can't clobber existing
  // credentials. The file holds private keys, so keep it owner-only.
  const tempPath = `${envPath}.${process.pid}.tmp`
  writeFileSync(tempPath, `${lines.join('\n')}\n`, { mode: 0o600 })
  renameSync(tempPath, envPath)
  chmodSync(envPath, 0o600)
}

export function requireApiKey(): string {
  const apiKey = process.env.OPENFORT_API_KEY
  if (!apiKey) {
    throw new Errors.IncurError({
      code: 'MISSING_API_KEY',
      message: 'OPENFORT_API_KEY is required.',
      hint: 'Run: openfort login',
    })
  }
  return apiKey
}
