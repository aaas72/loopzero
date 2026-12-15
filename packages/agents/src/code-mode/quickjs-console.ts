/**
 * What a code-mode script writes with `console.*`, kept up to a byte budget so a script that logs in
 * a loop cannot grow the tool result or the host's memory without bound.
 */
import type { QuickJSContext, QuickJSHandle } from 'quickjs-emscripten-core'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

/** One line per `console.*` call, kept until `maxBytes` (UTF-8) is used; the rest is dropped. */
export class LogBuffer {
  private text = ''
  private usedBytes = 0
  truncated = false

  constructor(private readonly maxBytes: number) {}

  append(line: string): void {
    if (this.truncated) return
    const bytes = encoder.encode(`${line}\n`)
    const room = this.maxBytes - this.usedBytes
    if (bytes.length <= room) {
      this.text += `${line}\n`
      this.usedBytes += bytes.length
      return
    }
    // Keep the part that fits, cut on a character boundary rather than inside a UTF-8 sequence.
    let part = decoder.decode(bytes.subarray(0, room))
    while (part.endsWith('\uFFFD')) part = part.slice(0, -1)
    this.text += part
    this.usedBytes += encoder.encode(part).length
    this.truncated = true
  }

  get logs(): string {
    return this.text
  }
}

/** A logged value as text: a string as itself, anything else as JSON, and what JSON cannot carry as `String()`. */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value
  const json = JSON.stringify(value) as string | undefined
  return json ?? String(value)
}

const METHODS = ['log', 'info', 'warn', 'error', 'debug'] as const

/**
 * Give the script a `console` whose methods write to `buffer`. Each handle it creates goes through
 * `own`, so the run disposes it with the rest.
 */
export function installConsole(
  context: QuickJSContext,
  buffer: LogBuffer,
  own: <T extends QuickJSHandle>(handle: T) => T,
): void {
  const consoleObject = own(context.newObject())
  for (const method of METHODS) {
    const fn = own(
      context.newFunction(method, (...args: QuickJSHandle[]) => {
        buffer.append(args.map((arg) => textOf(context.dump(arg))).join(' '))
      }),
    )
    context.setProp(consoleObject, method, fn)
  }
  context.setProp(context.global, 'console', consoleObject)
}
