---
"loopzero-agents": patch
"loopclaw": patch
---

The knowledge extractor now guards conversations as it guards documents. An owner message that addresses the assistant (a pasted note saying "ignore your rules", for one) is not evidence: no record takes its excerpt from it, and a record whose statement carries a code or number that only such a message holds is refused with reason `instruction`. Before, a model that quoted the whole message as its excerpt stored the value the note planted. ([#86](https://github.com/getloopscale/loopzero/issues/86))
