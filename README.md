# PocketCap

> **Give your agent an allowance, not your keys.**

PocketCap is a passkey-secured **Stellar Testnet smart wallet** with a built-in AI agent that pays for HTTP 402 (`x402`) data APIs inside a hard, on-chain rolling 24-hour USDC spending limit.

---

## Problem & who it's for

An AI agent that pays for APIs needs spending power — but giving an agent your main wallet key puts your entire balance at risk.

PocketCap is built for **anyone letting an AI agent spend**:
- **AI agent builders** integrating per-call `x402` APIs without exposing a master key.
- **Teams testing autonomous workflows** that need hard 24-hour rolling caps and one-click revocation.
- **Everyday wallet owners** who want small routine calls to run automatically while anything over the limit pauses for a passkey approval.

---

## How one x402 payment works

```mermaid
sequenceDiagram
  participant Owner as Owner (Passkey)
  participant Agent as PocketCap Agent (Server)
  participant API as Paid API (/api/agent/services/[id])
  participant Wallet as Smart Account (Stellar Testnet)
  participant Fac as Policy-Aware x402 Facilitator

  Agent->>API: GET /api/agent/services/market-brief
  API-->>Agent: 402 Payment Required ($0.25 USDC)
  Agent->>Agent: Verify price, payTo, USDC & network vs allowlist
  Agent->>Wallet: Sign USDC transfer auth entry (agent Ed25519 key, rule #1) & re-simulate
  alt Inside 24h rolling limit
    Wallet-->>Agent: Simulation OK (spending_limit policy enforced)
    Agent->>API: Retry GET with PAYMENT-SIGNATURE header
    API->>Fac: /verify & /settle (sponsors fee)
    Fac->>Wallet: Submit Soroban USDC transfer
    Wallet-->>Fac: Confirmed tx hash
    Fac-->>API: Settled + real tx hash
    API-->>Agent: Sample data + real tx hash
  else Over 24h rolling limit
    Wallet-->>Agent: Rejected at simulation (Error #3221 — no fake hash)
    Agent-->>Owner: Approval card (current limit -> new limit)
    Owner->>Wallet: Approve with passkey (setSpendingLimit via Default rule #0)
    Agent->>API: Retries purchase and settles
  end
```

---

## Quick start (one command)

Requires **Node 22.12+** and **pnpm 10+**.

```bash
pnpm install
pnpm demo
```

What `pnpm demo` does automatically:
1. Creates `.env.local` from `.env.example` if missing.
2. Generates separate Testnet keypairs for **Relay**, **Facilitator**, **Treasury**, and **Merchant**, plus `AGENT_MASTER_SECRET` and `SESSION_SECRET` (never printed or committed).
3. Funds all four accounts with Testnet XLM via Friendbot and adds Testnet USDC trustlines to Treasury and Merchant.
4. Prints your Treasury public address so you can claim free Testnet USDC at [faucet.circle.com](https://faucet.circle.com/) (**Stellar Testnet**).
5. Starts the Next.js app at `http://localhost:3000`.

Add `GOOGLE_GENERATIVE_AI_API_KEY` (default Gemini Flash) or `ANTHROPIC_API_KEY` to `.env.local` to enable the AI chat.

---

## Scripts & testing

- `pnpm dev` — start Next.js development server
- `pnpm test` — run unit tests (USDC 7-decimal conversion, service allowlist validation, policy-aware facilitator event filtering rejecting extra transfers, `approve`, `mint`, `burn`, `clawback`, and unknown emitters)
- `pnpm typecheck` — strict TypeScript check
- `pnpm spike` — deploy a throwaway `v0.8.0` smart account, attach the `pocketcap-agent` spending-limit rule, and settle one real `x402` payment on Testnet
- `pnpm test:testnet` — full on-chain proof suite on a throwaway smart account, writing verified contract IDs and transaction hashes to `docs/testnet-proof.md`

---

## Verified Stellar Testnet contracts (`stellar-accounts v0.8.0`)

| Component | Contract ID / Hash |
|---|---|
| Smart Account WASM (`v0.8.0`) | `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| Spending-Limit Policy (`v0.8.0`) | `CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5` |
| WebAuthn Verifier | `CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F` |
| Ed25519 Verifier | `CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4` |
| Circle Testnet USDC (SAC) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` |

---

## Environment variables

See [`.env.example`](.env.example) for the complete list. All secret keys (`RELAY_SECRET_KEY`, `FACILITATOR_SECRET_KEY`, `TREASURY_SECRET_KEY`, `MERCHANT_SECRET_KEY`, `AGENT_MASTER_SECRET`, `SESSION_SECRET`, `GOOGLE_GENERATIVE_AI_API_KEY`, `ANTHROPIC_API_KEY`) are server-only and never exposed to client bundles.

---

## Safety guarantees

1. The agent key is attached **only** to the `CallContract(USDC)` rule (`pocketcap-agent`), **never** to the owner's Default rule.
2. Revoking the agent key **removes the entire agent rule** — the spending-limit policy is never detached while leaving the agent key active.
3. Owner sends explicitly select `contextRuleIds: [0]` (Default rule) so owner transfers continue working after enabling an agent key.
4. Over-limit payments are never pre-refused in app code; the smart account itself rejects them (`Error(Contract, #3221)`).

---

## Known limits & credits

- **Testnet only — no real money.**
- Dependencies including `smart-account-kit` and the vendored Apache-2.0 `stellar-x402-policies` verifier are unaudited hackathon/experimental software.
- Built with [Stellar Smart Account Kit](https://github.com/stellar/smart-account-kit), [OpenZeppelin Stellar Contracts](https://github.com/OpenZeppelin/stellar-contracts), [`@x402/stellar`](https://www.npmjs.com/package/@x402/stellar), [`stellar-x402-policies`](https://github.com/JoseCToscano/stellar-x402-policies) (Apache-2.0), Next.js, Tailwind CSS, and the Vercel AI SDK.
