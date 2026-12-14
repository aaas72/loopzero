import { describe, it, expect } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parse as parseYaml } from 'yaml'

/**
 * T7.3 — Community scaffolding linter.
 *
 * External contributors should not hit a blank wall when they want to
 * report a bug or propose a feature. This test ensures the issue templates
 * exist and parse as the configuration GitHub reads.
 */

const ROOT = resolve(__dirname, '../..')

function r(...parts: string[]): string {
  return resolve(ROOT, ...parts)
}

describe('file presence', () => {
  it('Given .github/ISSUE_TEMPLATE/, Then bug_report.yml exists', () => {
    expect(existsSync(r('.github/ISSUE_TEMPLATE/bug_report.yml'))).toBe(true)
  })

  it('Given .github/ISSUE_TEMPLATE/, Then feature_request.yml exists', () => {
    expect(existsSync(r('.github/ISSUE_TEMPLATE/feature_request.yml'))).toBe(true)
  })

  it('Given .github/ISSUE_TEMPLATE/, Then config.yml exists (disables blank issues)', () => {
    expect(existsSync(r('.github/ISSUE_TEMPLATE/config.yml'))).toBe(true)
  })
})

describe('issue templates are valid YAML with required fields', () => {
  it('Given bug_report.yml, Then parses + has name + description + body', () => {
    const yaml = readFileSync(r('.github/ISSUE_TEMPLATE/bug_report.yml'), 'utf-8')
    const parsed = parseYaml(yaml) as { name?: string; description?: string; body?: unknown[] }
    expect(parsed.name).toBeTruthy()
    expect(parsed.description).toBeTruthy()
    expect(Array.isArray(parsed.body)).toBe(true)
    expect((parsed.body ?? []).length).toBeGreaterThan(0)
  })

  it('Given feature_request.yml, Then parses + has name + body', () => {
    const yaml = readFileSync(r('.github/ISSUE_TEMPLATE/feature_request.yml'), 'utf-8')
    const parsed = parseYaml(yaml) as { name?: string; body?: unknown[] }
    expect(parsed.name).toBeTruthy()
    expect(Array.isArray(parsed.body)).toBe(true)
  })

  it('Given config.yml, Then blank_issues_enabled === false', () => {
    const yaml = readFileSync(r('.github/ISSUE_TEMPLATE/config.yml'), 'utf-8')
    const parsed = parseYaml(yaml) as { blank_issues_enabled?: boolean }
    expect(parsed.blank_issues_enabled).toBe(false)
  })
})
