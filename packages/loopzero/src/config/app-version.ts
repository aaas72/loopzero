import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const versions = new Map<string, string | undefined>()

/**
 * The `version` of the app's `package.json`, which the MCP route names its server with. Undefined
 * when the project has no manifest or the manifest carries no string version; the server then names
 * the loopzero version instead. Read once per project root: the request paths call it per request.
 */
export function appVersionOf(projectRoot: string): string | undefined {
  if (versions.has(projectRoot)) return versions.get(projectRoot)
  const version = readAppVersion(projectRoot)
  versions.set(projectRoot, version)
  return version
}

function readAppVersion(projectRoot: string): string | undefined {
  let text: string
  try {
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- framework-controlled path: the project root plus a fixed name
    text = readFileSync(join(projectRoot, 'package.json'), 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined
    throw err
  }
  const version = (JSON.parse(text) as { version?: unknown }).version
  return typeof version === 'string' ? version : undefined
}
