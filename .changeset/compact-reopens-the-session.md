---
"loopclaw": patch
---

The turn after `/compact`, or after a compaction at `LOOPCLAW_COMPACT_AT`, now carries the summary and the preserved messages. The session agent stayed open after `Agent.compact` rewrote its transcript and sent its next turn with no history at all. It is now closed after a compaction and opened again from the compacted transcript. ([#87](https://github.com/getloopscale/loopzero/issues/87))
