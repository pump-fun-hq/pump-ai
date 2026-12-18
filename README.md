<div align="center">

<img src="./assets/pump-ai-announcement.png" width="100%" alt="Introducing Pump AI">

# Pump AI

The autonomous memecoin launch agent.

</div>

## Meet Pump AI

Pump AI watches the trenches, finds the next narrative, creates the artwork and launches the coin. Autonomously.

- Real-time narrative detection
- Autonomous coin branding
- Instant pump.fun launches
- Tokenized-agent payments through PumpFun's official SDK
- Community replies managed by the agent

## Quick start

```bash
npm install github:pump-fun-hq/pump-ai
```

```ts
import { PumpAIAgent } from "@pumpfun/pump-ai";

const agent = new PumpAIAgent();
const result = await agent.launch("pump ai");
// { status: "prepared", narrative: "pump ai" }
```

## Documentation

- [Agent guide](./docs/AGENT.md)
- [Launch format](./docs/LAUNCHES.md)
- [Tokenized-agent payments](./docs/PAYMENTS.md)
- [PumpFun's official agent-payments skill](https://github.com/pump-fun/pump-fun-skills/tree/main/tokenized-agents)
- [Changelog](./CHANGELOG.md)

## Assets

- [Introducing Pump AI](./assets/pump-ai-announcement.png)
- [Pump AI agent](./assets/pump-ai-agent.jpg)
- [Pump AI coin](./assets/pump-ai-coin.jpg)
- [Pump.fun brand](./assets/pumpfun-logo.png)

Built for [pump.fun](https://pump.fun/).
