# PocketCap — Agent Working Rules

These rules apply in every conversation working on this repository.

## Working process
1. Build in vertical slices in the agreed order. After each step: run it, verify it in the browser, tell the user what to click, then commit.
2. Never guess an SDK's API. Always read the README and source code of the installed version, and pin exact versions in `package.json`.
3. Never fake a balance, hash, payment, or success message. If something fails, surface the real error.
4. Never print, log, or commit a secret key, and never ask the user to paste a secret key into chat.
5. Passkey prompts cannot be completed by an agent; ask the user to complete them (or use a Chrome virtual authenticator in Playwright).
6. Keep the working product name in one place: `lib/config.ts`.
7. Keep all API routes on the Node.js runtime (`export const runtime = "nodejs"`), never Edge.

## Smart-account & safety rules (never break)
- The agent key goes **only** on the `CallContract(USDC)` rule, **never** on the Default rule.
- "Remove the limit" always means **revoking the whole agent rule**. Never detach the spending-limit policy while leaving the agent key active.
- Always select `contextRuleIds` explicitly when signing. Verify owner Default-rule sends continue to work after adding an agent rule.
- Rule names are at most 20 bytes (`pocketcap-agent`).
- Use separate funded Testnet accounts for the relay, facilitator, and treasury so sequence numbers do not collide.
- Secrets live only in server env vars (`.env*` is git-ignored; `.env.example` contains placeholders only). Never expose a secret in `NEXT_PUBLIC_*` or client bundles.
- Derive one agent key per wallet server-side via HMAC of a master secret and the wallet address.
- Never let app code or the AI model pre-refuse a payment over the limit; let the smart account itself reject it and decode the real contract error.
- Never let the AI model claim a payment happened unless a tool returned a real transaction hash.
- Agent tools are strictly limited to: `get_wallet_status`, `list_services`, `buy_service`, `request_limit_increase`.

## UI & copy rules
- Plain language only: "Daily limit (in the last 24 hours)", "Agent key", "Blocked". Never show "context rule" or "XDR" in the UI.
- Stitch gold (`#F5B32E`) is reserved strictly for the spending limit line and approval actions (on white, use gold fill with Ink `#121738` text).
- No purple-blue gradients, glass blur, blobs, emoji icons, all-caps eyebrows, arrows on buttons, fake stats, testimonials, or placeholder logos.
- Respect `prefers-reduced-motion`; keep touch targets at least 44px; ensure WCAG AA contrast.
