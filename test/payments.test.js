import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  PumpAIPayments,
  USDC_MINT,
  WRAPPED_SOL_MINT,
  DEFAULT_INVOICE_DURATION_SECONDS,
} from "../dist/payments.js";
import { PumpAIError } from "../dist/agent.js";

const require = createRequire(import.meta.url);
const { getInvoiceIdPDA, PUMP_AGENT_PAYMENTS_PROGRAM_ID } = require("@pump-fun/agent-payments-sdk");
const recentBlockhash = Keypair.generate().publicKey.toBase58();
const emptyChain = {
  getLatestBlockhash: async () => ({ blockhash: recentBlockhash, lastValidBlockHeight: 123 }),
  getSignaturesForAddress: async () => [],
};

function setup(options = {}) {
  const agentMint = Keypair.generate().publicKey;
  const user = Keypair.generate().publicKey;
  const payments = new PumpAIPayments({ agentMint, connection: emptyChain, ...options });
  return { agentMint, user, payments };
}

function invoiceFor(payments, user, overrides = {}) {
  return payments.createInvoice({
    user,
    amount: 1_000_000,
    memo: 123_456_789,
    startTime: 1_700_000_000,
    endTime: 1_700_003_600,
    ...overrides,
  });
}

test("builds real PumpFun USDC payment instructions and derives the official invoice PDA", async () => {
  const { agentMint, user, payments } = setup();
  const invoice = invoiceFor(payments, user);
  const [expectedInvoiceId] = getInvoiceIdPDA(
    agentMint,
    USDC_MINT,
    invoice.amount,
    invoice.memo,
    invoice.startTime,
    invoice.endTime,
  );
  assert.ok(invoice.invoiceId.equals(expectedInvoiceId));

  const instructions = await payments.buildAcceptPaymentInstructions(invoice);
  assert.equal(instructions.length, 2);
  assert.ok(instructions.at(-1).programId.equals(PUMP_AGENT_PAYMENTS_PROGRAM_ID));
});

test("builds the official wrapped-SOL payment flow", async () => {
  const { user, payments } = setup();
  const invoice = invoiceFor(payments, user, { currencyMint: WRAPPED_SOL_MINT });
  const instructions = await payments.buildAcceptPaymentInstructions(invoice);
  assert.equal(instructions.length, 6);
  assert.ok(instructions.some((instruction) => instruction.programId.equals(PUMP_AGENT_PAYMENTS_PROGRAM_ID)));
});

test("serializes an unsigned payment transaction for the payer wallet", async () => {
  const { user, payments } = setup();
  const invoice = invoiceFor(payments, user);
  const prepared = await payments.buildPaymentTransaction(invoice);
  const transaction = Transaction.from(Buffer.from(prepared.transaction, "base64"));

  assert.equal(transaction.recentBlockhash, recentBlockhash);
  assert.ok(transaction.feePayer.equals(user));
  assert.equal(transaction.signatures.length, 1);
  assert.equal(transaction.instructions.length, 2);
});

test("verifies a paid invoice through PumpFun's official payment API", async (t) => {
  const { agentMint, user, payments } = setup();
  const invoice = invoiceFor(payments, user);
  const originalFetch = globalThis.fetch;
  let requestedUrl;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
    return Response.json({
      user: user.toBase58(),
      tokenized_agent_mint: agentMint.toBase58(),
      currency_mint: USDC_MINT.toBase58(),
      amount: String(invoice.amount),
      memo: String(invoice.memo),
      start_time: String(invoice.startTime),
      end_time: String(invoice.endTime),
    });
  };

  assert.equal(await payments.verifyPayment(invoice), true);
  assert.ok(requestedUrl.startsWith("https://fun-block.pump.fun/agents/invoice-id"));
  assert.ok(requestedUrl.includes(invoice.invoiceId.toBase58()));
});

test("returns false for an unpaid invoice through the official RPC fallback", async (t) => {
  const { user, payments } = setup();
  const invoice = invoiceFor(payments, user);
  const originalFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = originalFetch; });
  globalThis.fetch = async () => new Response("not found", { status: 404 });

  assert.equal(await payments.verifyPayment(invoice), false);
});

test("generates unique memos and a bounded invoice window", () => {
  const { user, payments } = setup();
  const first = payments.createInvoice({ user, amount: 1_000_000 });
  const second = payments.createInvoice({ user, amount: 1_000_000 });
  assert.notEqual(first.memo, second.memo);
  assert.equal(first.endTime - first.startTime, DEFAULT_INVOICE_DURATION_SECONDS);
});

test("rejects malformed amounts, currencies, windows, and tampered invoices", async () => {
  const { user, payments } = setup();
  assert.throws(() => payments.createInvoice({ user, amount: 0 }), PumpAIError);
  assert.throws(() => payments.createInvoice({ user, amount: 100, currencyMint: Keypair.generate().publicKey }), PumpAIError);
  assert.throws(() => payments.createInvoice({ user, amount: 100, startTime: 200, endTime: 100 }), PumpAIError);

  const invoice = invoiceFor(payments, user);
  const tampered = { ...invoice, invoiceId: PublicKey.unique() };
  await assert.rejects(() => payments.buildAcceptPaymentInstructions(tampered), PumpAIError);
});
