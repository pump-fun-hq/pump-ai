export interface NarrativeCandidate {
  narrative: string;
  engagement?: number;
  observedAt?: string | Date;
}

export interface LaunchPlan {
  name: string;
  ticker: string;
  narrative: string;
  description: string;
}

export interface LaunchResult {
  status: "prepared" | "launched";
  narrative: string;
  signature?: string;
}

export interface LaunchReceipt {
  signature?: string;
}

export type LaunchExecutor = (plan: LaunchPlan) => Promise<LaunchReceipt | void>;

export interface PumpAIOptions {
  executor?: LaunchExecutor;
}

export class PumpAIError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PumpAIError";
  }
}

function cleanNarrative(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function validateNarrative(value: string): string {
  const narrative = cleanNarrative(value);
  if (narrative.length < 2) throw new PumpAIError("A narrative is required");
  if (narrative.length > 80) throw new PumpAIError("Narratives are limited to 80 characters");
  if (/^https?:\/\//i.test(narrative)) throw new PumpAIError("Use a narrative, not a URL");
  if (!/[\p{L}\p{N}]/u.test(narrative)) throw new PumpAIError("The narrative needs letters or numbers");
  return narrative;
}

function tickerFrom(narrative: string): string {
  return narrative.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
}

function timestamp(value?: string | Date): number {
  if (!value) return 0;
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  return Number.isFinite(time) ? time : 0;
}

export class PumpAIAgent {
  private readonly executor?: LaunchExecutor;

  constructor(options: PumpAIOptions = {}) {
    this.executor = options.executor;
  }

  async findNarrative(candidates: NarrativeCandidate[]): Promise<string> {
    if (!candidates.length) throw new PumpAIError("No narrative candidates supplied");
    const ranked = [...candidates].sort((a, b) => {
      const engagement = (b.engagement ?? 0) - (a.engagement ?? 0);
      return engagement || timestamp(b.observedAt) - timestamp(a.observedAt);
    });
    return validateNarrative(ranked[0].narrative);
  }

  async createLaunchPlan(narrative: string): Promise<LaunchPlan> {
    const clean = validateNarrative(narrative);
    return {
      name: clean,
      ticker: tickerFrom(clean),
      narrative: clean,
      description: `${clean}, launched autonomously by Pump AI`,
    };
  }

  async launch(narrative = "autodetect"): Promise<LaunchResult> {
    const plan = await this.createLaunchPlan(narrative);
    if (!this.executor) return { status: "prepared", narrative: plan.narrative };
    const receipt = await this.executor(plan);
    return { status: "launched", narrative: plan.narrative, signature: receipt?.signature };
  }
}
