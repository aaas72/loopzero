---
"loopzero-agents": minor
---

`AgentRunner.run` and `AgentRunner.stream` take `images`, which the model reads with the task, such as screenshots or video frames to review. They go with the first round only, since later rounds continue the same session. Before, a structured call through the runner could send text alone, and an app that needed the model to look at a picture had to drop the runner and rebuild its loop on the SDK agent. Giving `images` together with a custom `streamFactory` is refused with a `DelegationError`, because that factory has no way to send them. ([#92](https://github.com/getloopscale/loopzero/issues/92))
