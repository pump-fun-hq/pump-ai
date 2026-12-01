import test from "node:test";
import assert from "node:assert/strict";
import { PumpAIAgent, PumpAIError } from "../dist/agent.js";

test("prepares a normalized launch without an executor", async () => {
  const agent = new PumpAIAgent();
  const result = await agent.launch("  pump   ai  ");
  assert.deepEqual(result, { status: "prepared", narrative: "pump ai" });
});

test("builds a name and ticker from the narrative", async () => {
  const agent = new PumpAIAgent();
  const plan = await agent.createLaunchPlan("autonomous meme agent");
  assert.equal(plan.ticker, "AUTONOMOUS");
  assert.equal(plan.name, "autonomous meme agent");
});

test("selects the strongest narrative, then the freshest", async () => {
  const agent = new PumpAIAgent();
  const narrative = await agent.findNarrative([
    { narrative: "older", engagement: 50, observedAt: "2026-11-01" },
    { narrative: "stronger", engagement: 90 },
    { narrative: "fresher", engagement: 90, observedAt: "2026-12-01" },
  ]);
  assert.equal(narrative, "fresher");
});

test("passes the launch plan to an executor", async () => {
  let received;
  const agent = new PumpAIAgent({
    executor: async (plan) => {
      received = plan;
      return { signature: "pump-signature" };
    },
  });
  const result = await agent.launch("pump ai");
  assert.equal(received.ticker, "PUMPAI");
  assert.deepEqual(result, {
    status: "launched",
    narrative: "pump ai",
    signature: "pump-signature",
  });
});

test("rejects missing and malformed narratives", async () => {
  const agent = new PumpAIAgent();
  await assert.rejects(() => agent.launch(" "), PumpAIError);
  await assert.rejects(() => agent.launch("https://pump.fun"), PumpAIError);
  await assert.rejects(() => agent.findNarrative([]), PumpAIError);
});
