import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * getloopscale/loopzero#213: three of our published packages carried no `license`
 * field. An npm package without one is, by default, **all rights reserved**, and
 * the person installing the tarball receives no grant at all.
 *
 * Two things are asserted, both on manifests.
 *
 * **Present.** A publishable package declares `license`.
 *
 * **Consistent with the repository.** The declared licence matches the one the root
 * manifest declares. A manifest saying MIT inside an Apache-2.0 repository is worse
 * than an absent field: absence reads as "ask us", a wrong value is a grant somebody
 * may rely on, and it is not revocable once published.
 *
 * Private packages are exempt: nothing is published, so nobody receives a grant.
 */

const REPO = resolve(import.meta.dirname, '../..')

/** The SPDX id the root manifest declares for the repository. */
function repositoryLicence(): string {
  const { license } = JSON.parse(readFileSync(resolve(REPO, 'package.json'), 'utf-8')) as {
    license?: string
  }
  if (license === undefined) throw new Error('the root package.json declares no `license`')
  return license
}

interface Manifest {
  name?: string
  license?: string
  private?: boolean
}

function publishablePackages(): Array<{ dir: string; manifest: Manifest }> {
  return readdirSync(resolve(REPO, 'packages'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => ({
      dir: e.name,
      manifest: JSON.parse(
        readFileSync(resolve(REPO, 'packages', e.name, 'package.json'), 'utf-8'),
      ) as Manifest,
    }))
    .filter(({ manifest }) => manifest.private !== true)
}

describe('every publishable package grants a licence to whoever installs it', () => {
  const expected = repositoryLicence()
  const packages = publishablePackages()

  it('test_there_is_something_to_check', () => {
    // A glob that matches nothing passes every assertion below it.
    expect(packages.length).toBeGreaterThan(0)
  })

  it.each(packages.map((p) => [p.dir, p.manifest] as const))(
    'packages/%s declares a licence',
    (dir, manifest) => {
      expect(
        manifest.license,
        `packages/${dir} publishes as ${manifest.name ?? '(unnamed)'} with no \`license\` field, ` +
          `which npm treats as all rights reserved`,
      ).toBeDefined()
    },
  )

  it.each(packages.map((p) => [p.dir, p.manifest] as const))(
    'packages/%s declares the licence this repository grants',
    (dir, manifest) => {
      expect(
        manifest.license,
        `packages/${dir} declares ${String(manifest.license)} inside a ${expected} repository — ` +
          `a published grant cannot be taken back, so the two must not disagree`,
      ).toBe(expected)
    },
  )
})
