# Pump AI agent

Pump AI turns a live narrative into a normalized memecoin launch plan. It can prepare a launch on its own or pass that plan to a PumpFun launch executor.

## Prepare a launch

```ts
import { PumpAIAgent } from "@pumpfun/pump-ai";

const agent = new PumpAIAgent();
const result = await agent.launch("pump ai");
// { status: "prepared", narrative: "pump ai" }
```

## Connect a launch executor

```ts
const agent = new PumpAIAgent({
  executor: async (plan) => {
    const signature = await pumpFun.launch(plan);
    return { signature };
  },
});

const result = await agent.launch("pump ai");
```

The executor receives a validated `name`, `ticker`, `narrative`, and `description`. This keeps chain credentials outside the agent package.

## Select a narrative

```ts
const narrative = await agent.findNarrative(candidates);
```

Candidates are ranked by engagement and then recency. Empty or malformed narratives are rejected with `PumpAIError`.
