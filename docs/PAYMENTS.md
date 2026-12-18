# Tokenized-agent payments

Pump AI accepts USDC and wrapped SOL through PumpFun's official [`@pump-fun/agent-payments-sdk`](https://github.com/pump-fun/pump-fun-skills/tree/main/tokenized-agents), version 3.0.2.

The integration uses PumpFun's `PumpAgent` directly. It derives the official invoice PDA, builds an unsigned payment transaction for the payer, and verifies every invoice field through PumpFun before a service is delivered.

## Environment

```env
AGENT_TOKEN_MINT_ADDRESS=<your-tokenized-agent-mint-on-pump-fun>
SOLANA_RPC_URL=<your-mainnet-solana-rpc-url>
```

Use amounts in the smallest currency unit:

| Currency | Decimals | Example |
| --- | ---: | ---: |
| USDC | 6 | `1000000` = 1 USDC |
| Wrapped SOL | 9 | `1000000000` = 1 SOL |

Private keys stay in the payer's wallet. Pump AI never signs or submits the payment transaction.

## 1. Build the payment on the server

```ts
import { Connection } from "@solana/web3.js";
import { PumpAIPayments } from "@pumpfun/pump-ai";

const connection = new Connection(process.env.SOLANA_RPC_URL!);
const payments = new PumpAIPayments({
  agentMint: process.env.AGENT_TOKEN_MINT_ADDRESS!,
  connection,
});

const invoice = payments.createInvoice({
  user: payerWalletAddress,
  amount: 1_000_000, // 1 USDC; wrapped SOL is also supported
});

const prepared = await payments.buildPaymentTransaction(invoice);

// Return prepared.transaction (base64) and the invoice fields to your client.
// Keep the same invoice object on the server for verification after payment.
```

Invoices receive a unique memo and a one-hour payment window by default. You can provide explicit `memo`, `startTime`, and `endTime` values when your application already has an invoice record.

For custom transaction handling, call `buildAcceptPaymentInstructions(invoice)` to receive PumpFun's official instructions instead.

## 2. Let the payer sign and send

Deserialize the base64 transaction in the payer's wallet adapter, then sign and send it with `@solana/web3.js`. The payer is the transaction fee payer. Do not replace the transaction's instructions or any invoice field.

```ts
const transaction = Transaction.from(Buffer.from(prepared.transaction, "base64"));
const signed = await wallet.signTransaction(transaction);
const signature = await connection.sendRawTransaction(signed.serialize(), {
  skipPreflight: false,
  preflightCommitment: "confirmed",
});
```

## 3. Verify before delivering the service

```ts
const paid = await payments.verifyPayment(invoice);

if (!paid) {
  throw new Error("Payment not found or invoice fields do not match");
}

// Payment is verified by PumpFun. Deliver the service.
```

Verification uses the official PumpFun invoice API and its Solana RPC fallback. The payer, agent mint, currency, amount, memo, and time window must all match. A matching transaction with altered invoice fields is rejected.

## Source and compatibility

Upstream documentation: [PumpFun Tokenized Agent Payments](https://github.com/pump-fun/pump-fun-skills/tree/main/tokenized-agents).

Pump AI loads PumpFun's official CommonJS bundle because the SDK's current ESM bundle has a Node named-export compatibility issue. Both bundles contain the same official implementation; the integration tests exercise the real SDK, not a payment mock.
