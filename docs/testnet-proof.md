# PocketCap — Stellar Testnet Proof

Generated: 2026-12-27T13:30:21.533Z

## Verified Testnet Contracts
- **Smart Account (throwaway proof wallet):** [CB7F7JJW3UIOOBK443UFXMQ7IRFMAVRVYYTBE6MACPCM42GQVYWJ7GSH](https://stellar.expert/explorer/testnet/contract/CB7F7JJW3UIOOBK443UFXMQ7IRFMAVRVYYTBE6MACPCM42GQVYWJ7GSH)
- **Smart Account WASM Hash (v0.8.0):** `c514d35ea67eaea9bfc1fb3327854c0c06111bc1ddebd4fe217c504c1004b9e1`
- **Spending-Limit Policy (v0.8.0):** [CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5](https://stellar.expert/explorer/testnet/contract/CC3CEYQAP6NPNFIYSWL5MVZRCPJZGWX4XO7WDEJOUVGO2FZX5OONYPA5)
- **WebAuthn Verifier:** [CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F](https://stellar.expert/explorer/testnet/contract/CC7EKIHQP3TN4CARQDND6CEOY2UXLWWC2X5GHTD5NLAT7BG5GPZIOM3F)
- **Ed25519 Verifier:** [CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4](https://stellar.expert/explorer/testnet/contract/CAAVTMCBXEIBPR64EAASKFXERVPYFZA2JYP5A3BG6PESWEFUJX5IHKN4)
- **Testnet USDC (Circle SAC):** [CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA](https://stellar.expert/explorer/testnet/contract/CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA)

## Verified On-Chain Transactions & Policy Checks

| Check | Result | Transaction / Proof |
|---|---|---|
| Deploy v0.8.0 smart account | Passed | [8b79d25bd475fde411b1488903ebc4580753353b90658e28f648bff30045f8c3](https://stellar.expert/explorer/testnet/tx/8b79d25bd475fde411b1488903ebc4580753353b90658e28f648bff30045f8c3) |
| Add `pocketcap-agent` `CallContract(USDC)` rule ($1.00 / 24h) | Passed | [6f96514bcdc29d10e917668999141cbfd2779238311a7d08012b070e324ebc31](https://stellar.expert/explorer/testnet/tx/6f96514bcdc29d10e917668999141cbfd2779238311a7d08012b070e324ebc31) |
| Fund smart account ($3.00 Testnet USDC) | Passed | [dfe25221c5d71c67f43db9d5f5c6980d3fa1aed8d713c5098c42a6d5acc02592](https://stellar.expert/explorer/testnet/tx/dfe25221c5d71c67f43db9d5f5c6980d3fa1aed8d713c5098c42a6d5acc02592) |
| Agent pays $0.05 under limit via x402 facilitator | Passed | [bceff2363c03a648b5df13417cfafc39828317a67082fcf8ae2f5a195fc2cd7a](https://stellar.expert/explorer/testnet/tx/bceff2363c03a648b5df13417cfafc39828317a67082fcf8ae2f5a195fc2cd7a) |
| Over-limit payment ($2.00) blocked by smart account | Passed | Rejected at simulation with `Error(Contract, #3221)` |
| USDC `approve` blocked by spending-limit policy | Passed | Rejected at simulation with `Error(Contract, #3223)` |
| Owner Default-rule send ($0.05) still works | Passed | [268f1bd27694fc75b4122070f4c9776cd4238c65fbd2de5f8608b59bbc288dfd](https://stellar.expert/explorer/testnet/tx/268f1bd27694fc75b4122070f4c9776cd4238c65fbd2de5f8608b59bbc288dfd) |
| Revoke entire agent rule & confirm agent blocked | Passed | [8e8c2d0495b5b37eff573d2be683f008a2770eaf65109e2454e9aaf41ac93a98](https://stellar.expert/explorer/testnet/tx/8e8c2d0495b5b37eff573d2be683f008a2770eaf65109e2454e9aaf41ac93a98) |
