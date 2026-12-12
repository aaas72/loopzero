---
"loopclaw": patch
---

`/new` and `/reset` now take the conversation's earlier turns out of `memory_search` too, `corpus: "all"` included. Before, a model that searched its memory after a reset found the turns the owner had just reset away. The owner's other conversations stay searchable, and `/fork` and the rewind cut, which carry their history forward, keep theirs. ([#84](https://github.com/getloopscale/loopzero/issues/84))
