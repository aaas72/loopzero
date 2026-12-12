import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

import { describe, expect, it } from 'vitest'
import { parse } from 'yaml'

import {
  DEFAULT_SECONDS,
  liveTestFiles,
  measuredSeconds,
  planLiveShards,
} from '../../scripts/loopclaw-live-shards.mjs'

/**
 * The LoopClaw live job splits its files by measured duration. Count-based `vitest --shard` put
 * about 7 minutes of tests in one shard and the job hit its 10 minute limit (run 48978303255).
 */
interface LiveJob {
  name: string
  'timeout-minutes': number
  strategy: { matrix: { shard: number[] } }
  steps: { run?: string }[]
}

const WORKFLOW = parse(
  readFileSync(resolve(__dirname, '../../.github/workflows/live-model.yml'), 'utf8'),
) as { jobs: Record<string, LiveJob> }
const JOB = WORKFLOW.jobs['loopclaw-live'] as LiveJob
const SHARDS = JOB.strategy.matrix.shard
const COUNT = SHARDS.length
/** About 6 minutes of tests, leaving the build and setup room inside the job's limit. */
const MAX_SHARD_SECONDS = 360

describe('the LoopClaw live shards', () => {
  const files = liveTestFiles()
  const plan = planLiveShards(files, measuredSeconds(), COUNT)

  it('run every live test file in exactly one shard', () => {
    const planned = plan.flatMap((shard) => shard.files)
    expect(files.length).toBeGreaterThan(0)
    expect(new Set(planned).size).toBe(planned.length)
    expect([...planned].sort((a, b) => a.localeCompare(b))).toEqual(files)
    for (const shard of plan) expect(shard.files.length).toBeGreaterThan(0)
  })

  it(`keep every shard under ${String(MAX_SHARD_SECONDS)} s of measured tests`, () => {
    for (const [index, shard] of plan.entries()) {
      expect(
        shard.seconds,
        `shard ${String(index + 1)}: ${shard.files.join(', ')}`,
      ).toBeLessThanOrEqual(MAX_SHARD_SECONDS)
    }
  })

  it('are the shards the job runs: one matrix entry each, and the same count in name and step', () => {
    expect(SHARDS).toEqual(Array.from({ length: COUNT }, (_, index) => index + 1))
    expect(JOB.name).toContain(`/${String(COUNT)})`)
    const run = JOB.steps
      .map((step) => step.run ?? '')
      .find((text) => text.includes('loopclaw-live-shards.mjs'))
    expect(run).toContain(`node scripts/loopclaw-live-shards.mjs "\${SHARD}" ${String(COUNT)}`)
    expect(run).toContain('test:live:files --reporter=verbose "${FILES[@]}"')
    expect(run).not.toContain('--shard')
  })

  it('measure only files that exist', () => {
    const names = new Set(files.map((file) => file.replace(/^tests\/live\//, '')))
    expect(Object.keys(measuredSeconds()).filter((name) => !names.has(name))).toEqual([])
  })

  it('give an unmeasured file the default and still place it once', () => {
    const shards = planLiveShards(
      ['tests/live/a.live.test.ts', 'tests/live/new.live.test.ts'],
      { 'a.live.test.ts': 10 },
      2,
    )
    expect(shards).toEqual([
      { seconds: DEFAULT_SECONDS, files: ['tests/live/new.live.test.ts'] },
      { seconds: 10, files: ['tests/live/a.live.test.ts'] },
    ])
  })
})
