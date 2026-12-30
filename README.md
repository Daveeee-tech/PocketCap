# PocketCap

> **Give your agent an allowance, not your keys.**

- **Live Demo (Stellar Testnet):** [https://pocket-cap.vercel.app](https://pocket-cap.vercel.app)
- **GitHub Repository:** [https://github.com/Daveeee-tech/PocketCap](https://github.com/Daveeee-tech/PocketCap)
- **On-Chain Testnet Proof:** [`docs/testnet-proof.md`](docs/testnet-proof.md)

PocketCap is a passkey-secured **Stellar Testnet smart wallet** with a built-in AI agent that pays for live Stellar Testnet HTTP 402 (`x402`) data APIs inside a hard, on-chain rolling 24-hour USDC spending limit — complete with passkey human-in-the-loop approvals, persistent per-wallet transaction history, and a 1-click live Soroban Security Guardrails Tester.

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
    API-->>Agent: Live Stellar Testnet data + real tx hash
  else Over 24h rolling limit
    Wallet-->>Agent: Rejected at simulation (Error #3221 — no fake hash)
    Agent-->>Owner: Approval card (current limit -> new limit)
    Owner->>Wallet: Approve with passkey (setSpendingLimit via Default rule #0)
    Agent->>API: Retries purchase and settles
  end
```

---

## Live Stellar Testnet features

- **Live x402 Pay-Per-Call APIs:** All three paid endpoints return real-time Stellar Testnet data from Horizon & Soroban RPC after on-chain USDC settlement:
  - **Stellar Network Pulse (`$0.05`)** — live latest ledger sequence, protocol version, base/median/p90 stroop fees, and recent closed ledgers.
  - **Live SDEX Brief (`$0.25`)** — live Testnet `XLM / USDC` SDEX orderbook top bids, asks, and spread.
  - **Smart Wallet Security Audit (`$2.00`)** — live on-chain Soroban inspection of the paying wallet's balance, active rules, owner passkey signers, and rolling 24-hour allowance.
- **1-Click Security Guardrails Tester:** Inside the **Wallet** tab, click **Test guardrails live** to run 3 real read-only Soroban simulations (`$0` spent) with your derived agent key proving on-chain rejection of:
  1. Over-limit USDC transfer (`Error #3221`),
  2. Unlimited USDC `approve($10,000)` drainer exploit (`Error #3223`), and
  3. Owner passkey removal / wallet takeover (rejected by smart-account authorization).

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
- `pnpm test` — run all 23 unit tests (USDC 7-decimal conversion, service allowlist validation, policy-aware facilitator event filtering rejecting extra transfers/`approve`/`mint`/`burn`/`clawback`, transaction overlay/card/Markdown UI, live Stellar x402 services & Security Guardrails Tester, and persistent transaction history with wallet isolation)
- `pnpm typecheck` — strict TypeScript check
- `pnpm spike` — deploy a throwaway `v0.8.0` smart account, attach the `pocketcap-agent` spending-limit rule, and settle one real `x402` payment on Testnet
- `pnpm test:testnet` — full on-chain proof suite on a throwaway smart account, writing verified contract IDs and transaction hashes to `docs/testnet-proof.md`

---

## Verified Stellar Testnet contracts & transaction hashes (`stellar-accounts v0.8.0`)

| Component | Contract ID / Hash |
|---|---|
| Smart Account WASM (`v0.8.0`) | `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1` |
| Spending-Limit Policy (`v0.8.0`) | [`CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5`](https://stellar.expert/explorer/testnet/contract/CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5) |
| WebAuthn Verifier | [`CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F`](https://stellar.expert/explorer/testnet/contract/CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F) |
| Ed25519 Verifier | [`CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4`](https://stellar.expert/explorer/testnet/contract/CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4) |
| Circle Testnet USDC (SAC) | [`CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA) |

### Highlighted On-Chain Testnet Proofs (full log in [`docs/testnet-proof.md`](docs/testnet-proof.md))

| Proof | Transaction Hash |
|---|---|
| Live passkey smart account deployment (`CBFI7E...TK74`) | [`2f23ace9...042b`](https://stellar.expert/explorer/testnet/tx/2f23ace9f17bd9b1c79bbafc1f3d0501d2e0fa5265bef085f98c96edfa8e042b) |
| Live agent x402 payment (`$0.25` Market brief) | [`f5ecbd21...5a86`](https://stellar.expert/explorer/testnet/tx/f5ecbd217117ab71c479614872cc39e9f2e979c0e655d534105bb13a53665a86) |
| Proof suite: deploy smart account + add `$1` rule | [`8b79d25b...f8c3`](https://stellar.expert/explorer/testnet/tx/8b79d25bd475fde411b1488903ebc4580753353b90658e28f648bff30045f8c3) · [`6f96514b...bc31`](https://stellar.expert/explorer/testnet/tx/6f96514bcdc29d10e917668999141cbfd2779238311a7d08012b070e324ebc31) |
| Proof suite: x402 payment (`$0.05`) under limit | [`bceff236...cd7a`](https://stellar.expert/explorer/testnet/tx/bceff2363c03a648b5df13417cfafc39828317a67082fcf8ae2f5a195fc2cd7a) |
| Proof suite: over-limit (`$2.00`) & `approve` blocked | On-chain simulation rejected: `Error(Contract, #3221)` & `Error(Contract, #3223)` |
| Proof suite: owner Default-rule send & full rule revoke | [`268f1bd2...8dfd`](https://stellar.expert/explorer/testnet/tx/268f1bd27694fc75b4122070f4c9776cd4238c65fbd2de5f8608b59bbc288dfd) · [`8e8c2d04...a98`](https://stellar.expert/explorer/testnet/tx/8e8c2d0495b5b37eff573d2be683f008a2770eaf65109e2454e9aaf41ac93a98) |

---

## Environment variables

See [`.env.example`](.env.example) for the complete list. All secret keys (`RELAY_SECRET_KEY`, `FACILITATOR_SECRET_KEY`, `TREASURY_SECRET_KEY`, `MERCHANT_SECRET_KEY`, `AGENT_MASTER_SECRET`, `SESSION_SECRET`, `GOOGLE_GENERATIVE_AI_API_KEY`, `ANTHROPIC_API_KEY`, `UPSTASH_REDIS_REST_TOKEN` / `KV_REST_API_TOKEN`) are server-only and never exposed to client bundles. Locally, transaction history persists in SQLite (`data/pocketcap.db`) with zero setup; on Vercel it automatically uses Upstash Redis when `KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL` is configured.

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
- Licensed under the [MIT License](LICENSE).
