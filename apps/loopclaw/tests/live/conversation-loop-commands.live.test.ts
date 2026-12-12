import { mkdtempSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

import { afterAll, describe, expect, it } from 'vitest'

import {
  endInstances,
  roots,
  LIVE,
  token,
  chat,
  needsModel,
} from './support/conversation-commands-harness.js'

/**
 * `/loop`, at a fixed interval and self-paced, against a real model, each through an instance of its own. Split by command group out of
 * conversation-commands.live.test.ts, which held about 4 minutes of tests in one CI shard.
 */
afterAll(endInstances)

describe.skipIf(!LIVE)('the /loop command against a real model', () => {
  it(
    '/loop runs its prompt on the scheduler and answers in the chat, then shows it with status and stops it with a bare stop',
    { timeout: 300_000 },
    async () => {
      needsModel()
      const word = token()
      const prompt = `Reply with exactly this word and nothing else: ${word}`

      // The scheduled run builds its agent with the workers' factory, as `main.ts` passes it.
      const run = await chat(
        [`/loop 1m ${prompt}`, `@await:${word}`, '/loop status', '/loop stop', '/loop list'],
        { LOOPCLAW_LIVE_WORKERS: 'on' },
      )

      expect(run.replies[0], run.log).toMatch(
        /^Started loop loop-[0-9a-f]{6}: every 1m I will answer /,
      )
      expect(run.replies[1]!.toLowerCase(), run.log).toContain(word)
      expect(run.replies[2], run.log).toContain('Loops in this chat (1):')
      expect(run.replies[3], run.log).toBe('Stopped 1 loop.')
      expect(run.replies[4], run.log).toBe('No loop runs in this chat.')
    },
  )
  it(
    '/loop without an interval runs self-paced, waiting the delay the model picked before its second run, until /loop stop',
    { timeout: 420_000 },
    async () => {
      needsModel()
      const word = token()
      const times = join(mkdtempSync(join(tmpdir(), 'loopclaw-live-times-')), 'sent.json')
      roots.push(join(times, '..'))
      const prompt = `Reply with exactly this word: ${word}. Then pick 20 seconds as the delay before the next check.`

      // A minute of minimum delay would make two runs take minutes; 5s lets the model's 20s stand.
      const run = await chat(
        [`/loop ${prompt}`, `@await:${word}`, `@await:${word}`, '/loop status', '/loop stop'],
        { LOOPCLAW_LIVE_WORKERS: 'on', LOOPCLAW_LOOP_PACING_MIN: '5s', LOOPCLAW_LIVE_SENT_TIMES_FILE: times },
      )

      expect(run.replies[0], run.log).toMatch(
        /^Started loop loop-[0-9a-f]{6}: I will answer ".*" here, first in 5s, then after a delay I pick each time between 5s and 1h \(15m when I pick none\)\./s,
      )
      expect(run.replies[1]!.toLowerCase(), run.log).toContain(word)
      expect(run.replies[2]!.toLowerCase(), run.log).toContain(word)
      // The token that picked the delay never reaches the chat.
      expect(run.replies[1], run.log).not.toMatch(/\[NEXT/i)
      expect(run.log).toMatch(/scheduler: job loop self-paced: next run in 20s \(chosen by the run\)/)
      const answers = (JSON.parse(readFileSync(times, 'utf8')) as { text: string; at: number }[]).filter(
        (sent) => sent.text.toLowerCase().includes(word) && !sent.text.startsWith('Started loop'),
      )
      expect(answers.length, run.log).toBeGreaterThanOrEqual(2)
      const gap = answers[1]!.at - answers[0]!.at
      // The second answer comes after the chosen 20s plus its own turn, never on the 15m default.
      expect(gap, run.log).toBeGreaterThanOrEqual(20_000)
      expect(gap, run.log).toBeLessThan(110_000)
      expect(run.replies[3], run.log).toMatch(/^Loops in this chat \(1\):\n- loop-[0-9a-f]{6}: self-paced between 5s and 1h, next run in \d+s:/)
      expect(run.replies[4], run.log).toBe('Stopped 1 loop.')
    },
  )
  it(
    '/loop 30s runs its prompt every thirty seconds until /loop stop',
    { timeout: 420_000 },
    async () => {
      needsModel()
      const word = token()
      const times = join(mkdtempSync(join(tmpdir(), 'loopclaw-live-times-')), 'sent.json')
      roots.push(join(times, '..'))
      const prompt = `Reply with exactly this word and nothing else: ${word}`

      const run = await chat(
        [`/loop 30s ${prompt}`, `@await:${word}`, `@await:${word}`, '/loop status', '/loop stop'],
        { LOOPCLAW_LIVE_WORKERS: 'on', LOOPCLAW_LIVE_SENT_TIMES_FILE: times },
      )

      expect(run.replies[0], run.log).toMatch(/^Started loop loop-[0-9a-f]{6}: every 30s I will answer /)
      expect(run.replies[1]!.toLowerCase(), run.log).toContain(word)
      expect(run.replies[2]!.toLowerCase(), run.log).toContain(word)
      const answers = (JSON.parse(readFileSync(times, 'utf8')) as { text: string; at: number }[]).filter(
        (sent) => sent.text.toLowerCase().includes(word) && !sent.text.startsWith('Started loop'),
      )
      expect(answers.length, run.log).toBeGreaterThanOrEqual(2)
      // Both runs start on the 30s grid; only their turn times differ.
      const gap = answers[1]!.at - answers[0]!.at
      expect(gap, run.log).toBeGreaterThan(15_000)
      expect(gap, run.log).toBeLessThan(45_000)
      expect(run.replies[3], run.log).toMatch(/^Loops in this chat \(1\):\n- loop-[0-9a-f]{6}: every 30s: /)
      expect(run.replies[4], run.log).toBe('Stopped 1 loop.')
    },
  )
})
