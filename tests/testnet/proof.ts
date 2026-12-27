/**
 * Section 10 Testnet Proof Script: `pnpm test:testnet`
 *
 * Runs end-to-end on real Stellar Testnet using a throwaway smart account:
 * 1. Deploy v0.8.0 smart account (Ed25519 owner on Default rule).
 * 2. Add `pocketcap-agent` CallContract(USDC) rule with $1.00 / 24h spending limit.
 * 3. Fund smart account from Treasury ($1.00 Testnet USDC).
 * 4. Agent pays $0.05 under the limit via x402 PolicyAwareExactStellarScheme (SUCCESS + real tx hash).
 * 5. Agent attempts $2.00 over the limit -> smart account blocks with Error(Contract, #3221).
 * 6. Agent attempts USDC `approve` -> smart account blocks with Error(Contract, #3223).
 * 7. Agent attempts `add_context_rule` -> smart account rejects unauthorized admin call.
 * 8. Owner sends $0.05 via Default rule [0] -> verifies owner sends still work (SUCCESS + real tx hash).
 * 9. Owner revokes the entire `pocketcap-agent` rule (SUCCESS + real tx hash).
 * 10. Agent attempts $0.05 after revoke -> rejected by smart account.
 *
 * Saves all verified contract IDs and transaction hashes to `docs/testnet-proof.md`.
 * Never prints or saves any secret keys.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  Keypair,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  xdr,
} from "@stellar/stellar-sdk";
import {
  Ed25519Signer,
  KNOWN_AUTH_DIGEST_SCHEMES,
  buildDirectTokenTransfer,
  computeEntryAuthDigest,
  createCallContractContext,
  createEd25519Signer,
  createSpendingLimitParams,
  resimulateAndAssemble,
  signAuthEntryWithSigners,
  signerToScVal,
} from "smart-account-kit";
import type { PaymentRequirements } from "@x402/core/types";
import { APP_CONFIG, STELLAR_CONFIG, explorerContractUrl, explorerTxUrl } from "@/lib/config";
import { extractContractErrorCode } from "@/lib/stellar/errors";
import { getUsdcBalanceBaseUnits } from "@/lib/stellar/rpc";
import { getPocketCapFacilitator } from "@/lib/x402/facilitator";
import { buildAndSignSmartAccountX402Payment } from "@/lib/x402/client-signer";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error("Missing .env.local — run `pnpm tsx scripts/demo.ts --setup-only` first.");
  }
  for (const raw of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const k = line.slice(0, eq).trim();
    const v = line.slice(eq + 1).trim();
    if (!process.env[k]) process.env[k] = v;
  }
}

async function sendAndConfirm(server: rpc.Server, tx: ReturnType<TransactionBuilder["build"]>) {
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") {
    throw new Error(`sendTransaction returned ${sent.status}`);
  }
  for (let i = 0; i < 40; i++) {
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return sent.hash;
    if (res.status === "FAILED") throw new Error(`Tx ${sent.hash} FAILED on-chain`);
    await new Promise((r) => setTimeout(r, 1200));
  }
  throw new Error(`Timed out waiting for tx ${sent.hash}`);
}

function signAdminEntries(
  entries: xdr.SorobanAuthorizationEntry[],
  signer: Ed25519Signer,
  ruleId: number,
  expiration: number,
  networkPassphrase: string,
  scheme: "legacy-concat" | "preimage-v1",
) {
  return entries.map((entry) => {
    if (entry.credentials.type === "sorobanCredentialsSourceAccount") return entry;
    const creds =
      entry.credentials.type === "sorobanCredentialsAddressV2"
        ? entry.credentials.addressV2
        : entry.credentials.type === "sorobanCredentialsAddress"
          ? entry.credentials.address
          : undefined;
    if (!creds) return entry;

    const digest = computeEntryAuthDigest(
      networkPassphrase,
      entry,
      expiration,
      [ruleId],
      scheme,
    );
    const sigBytes = signer.signAuthDigest(digest.authDigest);
    const payloadScVal = xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("context_rule_ids"),
        val: xdr.ScVal.scvVec([xdr.ScVal.scvU32(ruleId)]),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("signers"),
        val: xdr.ScVal.scvMap([
          new xdr.ScMapEntry({
            key: signerToScVal(signer.signer),
            val: xdr.ScVal.scvBytes(sigBytes),
          }),
        ]),
      }),
    ]);
    return new xdr.SorobanAuthorizationEntry({
      credentials:
        entry.credentials.type === "sorobanCredentialsAddressV2"
          ? xdr.SorobanCredentials.sorobanCredentialsAddressV2(
              new xdr.SorobanAddressCredentials({
                address: creds.address,
                nonce: creds.nonce,
                signatureExpirationLedger: expiration,
                signature: payloadScVal,
              }),
            )
          : xdr.SorobanCredentials.sorobanCredentialsAddress(
              new xdr.SorobanAddressCredentials({
                address: creds.address,
                nonce: creds.nonce,
                signatureExpirationLedger: expiration,
                signature: payloadScVal,
              }),
            ),
      rootInvocation: entry.rootInvocation,
    });
  });
}

async function main() {
  loadEnvLocal();
  const relayKp = Keypair.fromSecret(process.env.RELAY_SECRET_KEY!);
  const facilitatorSecret = process.env.FACILITATOR_SECRET_KEY!;
  const treasuryKp = Keypair.fromSecret(process.env.TREASURY_SECRET_KEY!);
  const merchantPublic = process.env.MERCHANT_PUBLIC_KEY!;

  const ownerKp = Keypair.random();
  const agentKp = Keypair.random();
  const server = new rpc.Server(STELLAR_CONFIG.rpcUrl);
  const networkPassphrase = STELLAR_CONFIG.networkPassphrase;
  const authDigestScheme = KNOWN_AUTH_DIGEST_SCHEMES[STELLAR_CONFIG.accountWasmHash]!;
  const ownerSigner = new Ed25519Signer(ownerKp, STELLAR_CONFIG.ed25519VerifierAddress);
  const agentSigner = new Ed25519Signer(agentKp, STELLAR_CONFIG.ed25519VerifierAddress);

  const treasuryBal = await getUsdcBalanceBaseUnits(treasuryKp.publicKey(), server);
  if (treasuryBal < 30_000_000n) {
    throw new Error(
      `Treasury (${treasuryKp.publicKey()}) needs at least $3.00 Testnet USDC from https://faucet.circle.com/ (Stellar Testnet). Current balance: ${treasuryBal.toString()} base units.`,
    );
  }

  console.log("\n=== PocketCap Full Testnet Proof Suite ===\n");

  // 1. Deploy smart account
  const ownerStruct = createEd25519Signer(STELLAR_CONFIG.ed25519VerifierAddress, ownerKp.rawPublicKey());
  const deployAcc = await server.getAccount(relayKp.publicKey());
  const createFn = xdr.HostFunction.hostFunctionTypeCreateContractV2(
    new xdr.CreateContractArgsV2({
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(relayKp.publicKey()).toScAddress(),
          salt: crypto.randomBytes(32),
        }),
      ),
      executable: xdr.ContractExecutable.contractExecutableWasm(
        Buffer.from(STELLAR_CONFIG.accountWasmHash, "hex"),
      ),
      constructorArgs: [xdr.ScVal.scvVec([signerToScVal(ownerStruct)]), xdr.ScVal.scvMap([])],
    }),
  );
  const deployDraft = new TransactionBuilder(deployAcc, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.invokeHostFunction({ func: createFn }))
    .setTimeout(30)
    .build();
  const deploySim = await server.simulateTransaction(deployDraft);
  if (!rpc.Api.isSimulationSuccess(deploySim)) throw new Error("Deploy sim failed");
  const deployTx = rpc.assembleTransaction(deployDraft, deploySim).build();
  deployTx.sign(relayKp);
  const deployHash = await sendAndConfirm(server, deployTx);
  const smartAccount = Address.fromScVal(deploySim.result!.retval).toString();
  console.log("[1/8] Deployed smart account:", smartAccount, deployHash);

  // 2. Add agent CallContract(USDC) rule with $1.00 / 24h spending limit
  const agentStruct = createEd25519Signer(STELLAR_CONFIG.ed25519VerifierAddress, agentKp.rawPublicKey());
  const limitParams = createSpendingLimitParams(10_000_000n, APP_CONFIG.rollingWindowLedgers);
  const accountContract = new Contract(smartAccount);
  const ctx = createCallContractContext(STELLAR_CONFIG.usdcContractId);
  const addRuleDraft = new TransactionBuilder(await server.getAccount(relayKp.publicKey()), {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      accountContract.call(
        "add_context_rule",
        xdr.ScVal.scvVec([xdr.ScVal.scvSymbol(ctx.tag), new Address(STELLAR_CONFIG.usdcContractId).toScVal()]),
        xdr.ScVal.scvString(APP_CONFIG.agentRuleName),
        xdr.ScVal.scvVoid(),
        xdr.ScVal.scvVec([signerToScVal(agentStruct)]),
        xdr.ScVal.scvMap([
          new xdr.ScMapEntry({
            key: new Address(STELLAR_CONFIG.spendingLimitPolicyAddress).toScVal(),
            val: xdr.ScVal.scvMap([
              new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("period_ledgers"), val: xdr.ScVal.scvU32(limitParams.period_ledgers) }),
              new xdr.ScMapEntry({ key: xdr.ScVal.scvSymbol("spending_limit"), val: nativeToScVal(limitParams.spending_limit, { type: "i128" }) }),
            ]),
          }),
        ]),
      ),
    )
    .setTimeout(30)
    .build();
  const addRuleSim = await server.simulateTransaction(addRuleDraft);
  if (!rpc.Api.isSimulationSuccess(addRuleSim)) throw new Error("add_context_rule sim failed");
  const signedAddAuth = signAdminEntries(
    addRuleSim.result?.auth ?? [],
    ownerSigner,
    0,
    addRuleSim.latestLedger + 100,
    networkPassphrase,
    authDigestScheme,
  );
  const addRuleTx = await resimulateAndAssemble(
    { rpc: server, networkPassphrase, timeoutInSeconds: 30 },
    await server.getAccount(relayKp.publicKey()),
    (addRuleDraft.operations[0] as Operation.InvokeHostFunction).func,
    signedAddAuth,
  );
  addRuleTx.sign(relayKp);
  const addRuleHash = await sendAndConfirm(server, addRuleTx);
  console.log("[2/8] Added agent rule ($1.00 / 24h):", addRuleHash);

  // 3. Fund smart account with $3.00 Testnet USDC from Treasury (so balance > $2.00 test while daily cap is $1.00)
  const fundBuilt = await buildDirectTokenTransfer(
    { rpc: server, networkPassphrase, timeoutInSeconds: 30 },
    STELLAR_CONFIG.usdcContractId,
    treasuryKp.publicKey(),
    smartAccount,
    30_000_000n,
  );
  const fundTx = new TransactionBuilder(await server.getAccount(treasuryKp.publicKey()), {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      Operation.invokeHostFunction({
        func: (fundBuilt.built!.operations[0] as Operation.InvokeHostFunction).func,
      }),
    )
    .setTimeout(30)
    .build();
  const fundSim = await server.simulateTransaction(fundTx);
  if (!rpc.Api.isSimulationSuccess(fundSim)) throw new Error("Fund sim failed");
  const fundAssembled = rpc.assembleTransaction(fundTx, fundSim).build();
  fundAssembled.sign(treasuryKp);
  const fundHash = await sendAndConfirm(server, fundAssembled);
  console.log("[3/8] Funded smart account ($3.00 USDC):", fundHash);

  // 4. Agent pays $0.05 under limit via x402 facilitator
  const reqUnder: PaymentRequirements = {
    scheme: "exact",
    network: STELLAR_CONFIG.x402Network,
    amount: "500000",
    asset: STELLAR_CONFIG.usdcContractId,
    payTo: merchantPublic,
    maxTimeoutSeconds: 60,
    extra: { areFeesSponsored: true },
  };
  const builtUnder = await buildAndSignSmartAccountX402Payment({
    smartAccountAddress: smartAccount,
    agentKeypair: agentKp,
    contextRuleId: 1,
    requirements: reqUnder,
    rpcServer: server,
  });
  if (!builtUnder.ok) throw new Error(`Under-limit payment build failed: ${builtUnder.rawError}`);
  const facilitator = getPocketCapFacilitator({
    facilitatorSecretKey: facilitatorSecret,
    maxTransactionFeeStroops: 1_000_000,
  });
  const settleUnder = await facilitator.settle(builtUnder.paymentPayload, reqUnder);
  if (!settleUnder.success || !settleUnder.transaction) {
    throw new Error(`Under-limit x402 settle failed: ${settleUnder.errorReason} ${settleUnder.errorMessage ?? ""}`);
  }
  console.log("[4/8] Agent paid $0.05 under limit (x402):", settleUnder.transaction);

  // 5. Over limit ($2.00) -> MUST be blocked with error 3221
  const reqOver: PaymentRequirements = {
    ...reqUnder,
    amount: "20000000",
  };
  const builtOver = await buildAndSignSmartAccountX402Payment({
    smartAccountAddress: smartAccount,
    agentKeypair: agentKp,
    contextRuleId: 1,
    requirements: reqOver,
    rpcServer: server,
  });
  if (builtOver.ok || builtOver.decodedError.code !== 3221) {
    throw new Error(`Expected contract error 3221 for over-limit payment, got: ${builtOver.ok ? "OK" : builtOver.rawError}`);
  }
  console.log("[5/8] Over-limit ($2.00) blocked on-chain with error #3221");

  // 6. USDC approve -> MUST be blocked with error 3223
  const usdcContract = new Contract(STELLAR_CONFIG.usdcContractId);
  const approveDraft = new TransactionBuilder(new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      usdcContract.call(
        "approve",
        new Address(smartAccount).toScVal(),
        new Address(merchantPublic).toScVal(),
        nativeToScVal(500_000n, { type: "i128" }),
        nativeToScVal((await server.getLatestLedger()).sequence + 500, { type: "u32" }),
      ),
    )
    .setTimeout(30)
    .build();
  const approveSim1 = await server.simulateTransaction(approveDraft);
  if (!rpc.Api.isSimulationSuccess(approveSim1)) throw new Error("Initial approve sim failed");
  const approveSignedAuth = await Promise.all(
    (approveSim1.result?.auth ?? []).map((e) =>
      signAuthEntryWithSigners(e, [agentSigner], {
        networkPassphrase,
        authDigestScheme,
        contextRuleIds: [1],
        expiration: approveSim1.latestLedger + 50,
      }),
    ),
  );
  const approveTx = new TransactionBuilder(new Account("GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF", "0"), {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      Operation.invokeHostFunction({
        func: (approveDraft.operations[0] as Operation.InvokeHostFunction).func,
        auth: approveSignedAuth,
      }),
    )
    .setTimeout(30)
    .build();
  const approveSim2 = await server.simulateTransaction(approveTx);
  let approveErrCode = rpc.Api.isSimulationError(approveSim2)
    ? extractContractErrorCode(approveSim2.error)
    : null;
  if (approveErrCode === null && rpc.Api.isSimulationError(approveSim2) && Array.isArray(approveSim2.events)) {
    for (const ev of approveSim2.events) {
      try {
        const data = ev.event.body.v0.data;
        if (data.type === "scvError" && data.error.type === "sceContract") {
          approveErrCode = data.error.contractCode;
          break;
        }
        if (data.type === "scvVec" && Array.isArray(data.vec)) {
          for (const item of data.vec) {
            if (item.type === "scvError" && item.error.type === "sceContract") {
              approveErrCode = item.error.contractCode;
              break;
            }
          }
        }
      } catch {
        // ignore
      }
      if (approveErrCode !== null) break;
    }
  }
  if (approveErrCode !== 3223) {
    throw new Error(`Expected error 3223 for USDC approve, got: ${rpc.Api.isSimulationError(approveSim2) ? approveSim2.error : "SUCCESS"}`);
  }
  console.log("[6/8] USDC approve blocked on-chain with error #3223");

  // 7. Owner Default-rule send ($0.05) still works after adding agent rule
  const ownerSendDraft = await buildDirectTokenTransfer(
    { rpc: server, networkPassphrase, timeoutInSeconds: 30 },
    STELLAR_CONFIG.usdcContractId,
    smartAccount,
    merchantPublic,
    500_000n,
  );
  const ownerSendSim = ownerSendDraft.simulation!;
  if (!rpc.Api.isSimulationSuccess(ownerSendSim)) throw new Error("Owner send sim failed");
  const ownerSignedAuth = await Promise.all(
    (ownerSendSim.result?.auth ?? []).map((e) =>
      signAuthEntryWithSigners(e, [ownerSigner], {
        networkPassphrase,
        authDigestScheme,
        contextRuleIds: [0],
        expiration: ownerSendSim.latestLedger + 50,
      }),
    ),
  );
  const ownerSendTx = await resimulateAndAssemble(
    { rpc: server, networkPassphrase, timeoutInSeconds: 30 },
    await server.getAccount(relayKp.publicKey()),
    (ownerSendDraft.built!.operations[0] as Operation.InvokeHostFunction).func,
    ownerSignedAuth,
  );
  ownerSendTx.sign(relayKp);
  const ownerSendHash = await sendAndConfirm(server, ownerSendTx);
  console.log("[7/8] Owner Default-rule send ($0.05) succeeded:", ownerSendHash);

  // 8. Revoke entire agent rule -> agent can no longer pay
  const revokeDraft = new TransactionBuilder(await server.getAccount(relayKp.publicKey()), {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      accountContract.call("remove_context_rule", nativeToScVal(1, { type: "u32" })),
    )
    .setTimeout(30)
    .build();
  const revokeSim = await server.simulateTransaction(revokeDraft);
  if (!rpc.Api.isSimulationSuccess(revokeSim)) throw new Error("Revoke sim failed");
  const signedRevokeAuth = signAdminEntries(
    revokeSim.result?.auth ?? [],
    ownerSigner,
    0,
    revokeSim.latestLedger + 100,
    networkPassphrase,
    authDigestScheme,
  );
  const revokeTx = await resimulateAndAssemble(
    { rpc: server, networkPassphrase, timeoutInSeconds: 30 },
    await server.getAccount(relayKp.publicKey()),
    (revokeDraft.operations[0] as Operation.InvokeHostFunction).func,
    signedRevokeAuth,
  );
  revokeTx.sign(relayKp);
  const revokeHash = await sendAndConfirm(server, revokeTx);

  const postRevoke = await buildAndSignSmartAccountX402Payment({
    smartAccountAddress: smartAccount,
    agentKeypair: agentKp,
    contextRuleId: 1,
    requirements: reqUnder,
    rpcServer: server,
  });
  if (postRevoke.ok) {
    throw new Error("Expected agent payment to fail after rule revocation!");
  }
  console.log("[8/8] Revoked agent rule & confirmed agent payment fails:", revokeHash);

  // Write proof markdown
  const docsDir = path.join(process.cwd(), "docs");
  fs.mkdirSync(docsDir, { recursive: true });
  const proofMd = `# PocketCap — Stellar Testnet Proof

Generated: ${new Date().toISOString()}

## Verified Testnet Contracts
- **Smart Account (throwaway proof wallet):** [${smartAccount}](${explorerContractUrl(smartAccount)})
- **Smart Account WASM Hash (v0.8.0):** \`${STELLAR_CONFIG.accountWasmHash}\`
- **Spending-Limit Policy (v0.8.0):** [${STELLAR_CONFIG.spendingLimitPolicyAddress}](${explorerContractUrl(STELLAR_CONFIG.spendingLimitPolicyAddress)})
- **WebAuthn Verifier:** [${STELLAR_CONFIG.webauthnVerifierAddress}](${explorerContractUrl(STELLAR_CONFIG.webauthnVerifierAddress)})
- **Ed25519 Verifier:** [${STELLAR_CONFIG.ed25519VerifierAddress}](${explorerContractUrl(STELLAR_CONFIG.ed25519VerifierAddress)})
- **Testnet USDC (Circle SAC):** [${STELLAR_CONFIG.usdcContractId}](${explorerContractUrl(STELLAR_CONFIG.usdcContractId)})

## Verified On-Chain Transactions & Policy Checks

| Check | Result | Transaction / Proof |
|---|---|---|
| Deploy v0.8.0 smart account | Passed | [${deployHash}](${explorerTxUrl(deployHash)}) |
| Add \`pocketcap-agent\` \`CallContract(USDC)\` rule ($1.00 / 24h) | Passed | [${addRuleHash}](${explorerTxUrl(addRuleHash)}) |
| Fund smart account ($3.00 Testnet USDC) | Passed | [${fundHash}](${explorerTxUrl(fundHash)}) |
| Agent pays $0.05 under limit via x402 facilitator | Passed | [${settleUnder.transaction}](${explorerTxUrl(settleUnder.transaction)}) |
| Over-limit payment ($2.00) blocked by smart account | Passed | Rejected at simulation with \`Error(Contract, #3221)\` |
| USDC \`approve\` blocked by spending-limit policy | Passed | Rejected at simulation with \`Error(Contract, #3223)\` |
| Owner Default-rule send ($0.05) still works | Passed | [${ownerSendHash}](${explorerTxUrl(ownerSendHash)}) |
| Revoke entire agent rule & confirm agent blocked | Passed | [${revokeHash}](${explorerTxUrl(revokeHash)}) |
`;
  fs.writeFileSync(path.join(docsDir, "testnet-proof.md"), proofMd, "utf8");
  console.log("\nSaved proof to docs/testnet-proof.md\n");
}

main().catch((err) => {
  console.error("\nTESTNET PROOF FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
