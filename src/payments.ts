import { createRequire } from "node:module";
import { PublicKey, Transaction } from "@solana/web3.js";
import type { Connection, TransactionInstruction } from "@solana/web3.js";
import type { PumpAgent as OfficialPumpAgent, PumpEnvironment } from "@pump-fun/agent-payments-sdk";
import { PumpAIError } from "./agent.js";

const require = createRequire(import.meta.url);
// PumpFun's ESM bundle has a Node named-export issue. Its official CJS bundle is stable.
const { PumpAgent, getInvoiceIdPDA } = require("@pump-fun/agent-payments-sdk") as typeof import("@pump-fun/agent-payments-sdk");

export const USDC_MINT = new PublicKey("EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v");
export const WRAPPED_SOL_MINT = new PublicKey("So11111111111111111111111111111111111111112");
export const DEFAULT_INVOICE_DURATION_SECONDS = 3600;

export interface PumpAIPaymentOptions {
  agentMint: PublicKey | string;
  connection?: Connection;
  environment?: PumpEnvironment;
}

export interface CreateInvoiceInput {
  user: PublicKey | string;
  currencyMint?: PublicKey | string;
  /** Amount in the currency's smallest unit: 6 decimals for USDC, 9 for SOL. */
  amount: number;
  memo?: number;
  startTime?: number;
  endTime?: number;
  computeUnitLimit?: number;
  computeUnitPrice?: number;
}

export interface PaymentInvoice {
  user: PublicKey;
  agentMint: PublicKey;
  currencyMint: PublicKey;
  amount: number;
  memo: number;
  startTime: number;
  endTime: number;
  invoiceId: PublicKey;
  computeUnitLimit?: number;
  computeUnitPrice?: number;
}

export interface PreparedPayment {
  /** Base64-encoded unsigned Solana transaction for the payer's wallet. */
  transaction: string;
  invoice: PaymentInvoice;
}

function asPublicKey(value: PublicKey | string, label: string): PublicKey {
  try {
    return value instanceof PublicKey ? value : new PublicKey(value);
  } catch {
    throw new PumpAIError(`${label} must be a valid Solana public key`);
  }
}

function asPositiveInteger(value: number, label: string): number {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new PumpAIError(`${label} must be a positive whole number`);
  }
  return value;
}

function asOptionalPositiveInteger(value: number | undefined, label: string): number | undefined {
  return value === undefined ? undefined : asPositiveInteger(value, label);
}

function assertSupportedCurrency(currencyMint: PublicKey): void {
  if (!currencyMint.equals(USDC_MINT) && !currencyMint.equals(WRAPPED_SOL_MINT)) {
    throw new PumpAIError("Pump AI payments support USDC and wrapped SOL");
  }
}

function newMemo(): number {
  return Math.floor(Math.random() * 900_000_000_000) + 100_000;
}

export class PumpAIPayments {
  readonly agentMint: PublicKey;
  private readonly agent: OfficialPumpAgent;
  private readonly connection?: Connection;

  constructor(options: PumpAIPaymentOptions) {
    this.agentMint = asPublicKey(options.agentMint, "agentMint");
    this.connection = options.connection;
    this.agent = new PumpAgent(this.agentMint, options.environment ?? "mainnet", options.connection);
  }

  createInvoice(input: CreateInvoiceInput): PaymentInvoice {
    const user = asPublicKey(input.user, "user");
    const currencyMint = asPublicKey(input.currencyMint ?? USDC_MINT, "currencyMint");
    assertSupportedCurrency(currencyMint);

    const amount = asPositiveInteger(input.amount, "amount");
    const memo = input.memo === undefined ? newMemo() : asPositiveInteger(input.memo, "memo");
    const startTime = input.startTime ?? Math.floor(Date.now() / 1000);
    const endTime = input.endTime ?? startTime + DEFAULT_INVOICE_DURATION_SECONDS;
    asPositiveInteger(startTime, "startTime");
    asPositiveInteger(endTime, "endTime");
    if (endTime <= startTime) throw new PumpAIError("endTime must be later than startTime");

    const [invoiceId] = getInvoiceIdPDA(this.agentMint, currencyMint, amount, memo, startTime, endTime);
    return {
      user,
      agentMint: this.agentMint,
      currencyMint,
      amount,
      memo,
      startTime,
      endTime,
      invoiceId,
      computeUnitLimit: asOptionalPositiveInteger(input.computeUnitLimit, "computeUnitLimit"),
      computeUnitPrice: asOptionalPositiveInteger(input.computeUnitPrice, "computeUnitPrice"),
    };
  }

  private assertInvoice(invoice: PaymentInvoice): void {
    if (!invoice.agentMint.equals(this.agentMint)) throw new PumpAIError("Invoice belongs to another agent");
    assertSupportedCurrency(invoice.currencyMint);
    asPositiveInteger(invoice.amount, "amount");
    asPositiveInteger(invoice.memo, "memo");
    asPositiveInteger(invoice.startTime, "startTime");
    asPositiveInteger(invoice.endTime, "endTime");
    if (invoice.endTime <= invoice.startTime) throw new PumpAIError("endTime must be later than startTime");
    const [expectedInvoiceId] = getInvoiceIdPDA(
      this.agentMint,
      invoice.currencyMint,
      invoice.amount,
      invoice.memo,
      invoice.startTime,
      invoice.endTime,
    );
    if (!expectedInvoiceId.equals(invoice.invoiceId)) throw new PumpAIError("Invoice ID does not match its fields");
  }

  async buildAcceptPaymentInstructions(invoice: PaymentInvoice): Promise<TransactionInstruction[]> {
    this.assertInvoice(invoice);
    return this.agent.buildAcceptPaymentInstructions({
      user: invoice.user,
      currencyMint: invoice.currencyMint,
      amount: invoice.amount,
      memo: invoice.memo,
      startTime: invoice.startTime,
      endTime: invoice.endTime,
      computeUnitLimit: invoice.computeUnitLimit,
      computeUnitPrice: invoice.computeUnitPrice,
    });
  }

  async buildPaymentTransaction(invoice: PaymentInvoice): Promise<PreparedPayment> {
    if (!this.connection) throw new PumpAIError("A Solana connection is required to build a payment transaction");
    const instructions = await this.buildAcceptPaymentInstructions(invoice);
    const { blockhash } = await this.connection.getLatestBlockhash("confirmed");
    const transaction = new Transaction({ feePayer: invoice.user, recentBlockhash: blockhash });
    transaction.add(...instructions);
    const serialized = transaction.serialize({ requireAllSignatures: false, verifySignatures: false });
    return { transaction: Buffer.from(serialized).toString("base64"), invoice };
  }

  async verifyPayment(invoice: PaymentInvoice): Promise<boolean> {
    this.assertInvoice(invoice);
    return this.agent.validateInvoicePayment({
      user: invoice.user,
      currencyMint: invoice.currencyMint,
      amount: invoice.amount,
      memo: invoice.memo,
      startTime: invoice.startTime,
      endTime: invoice.endTime,
    });
  }
}
