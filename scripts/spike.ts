/**
 * Section 9 Spike Script: `pnpm spike`
 *
 * Proves the riskiest flow end-to-end on real Stellar Testnet BEFORE building UI:
 * 1. Deploys a throwaway v0.8.0 smart account (Ed25519 owner on Default rule).
 * 2. Adds the `pocketcap-agent` CallContract(USDC) rule with `spending_limit` policy ($1.00 / 24h).
 * 3. Funds the smart account with USDC (from Treasury if funded, otherwise prints instructions).
 * 4. Builds & signs an x402 USDC payment ($0.05) with `signAuthEntryWithSigners` + `Ed25519Signer`.
 * 5. Verifies & settles it through our `PolicyAwareExactStellarScheme` facilitator.
 * 6. Prints the real Testnet transaction hashes!
 *
 * Never prints secret keys.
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
  StrKey,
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
  signerToScVal,
} from "smart-account-kit";
import type { PaymentRequirements } from "@x402/core/types";
import { APP_CONFIG, STELLAR_CONFIG } from "@/lib/config";
import { getUsdcBalanceBaseUnits } from "@/lib/stellar/rpc";
import { getPocketCapFacilitator } from "@/lib/x402/facilitator";
import { buildAndSignSmartAccountX402Payment } from "@/lib/x402/client-signer";

function loadEnvLocal() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error("Missing .env.local — run `pnpm tsx scripts/demo.ts --setup-only` first.");
  }
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function sendAndConfirm(server: rpc.Server, tx: ReturnType<TransactionBuilder["build"]>) {
  const sent = await server.sendTransaction(tx);
  if (sent.status !== "PENDING") {
    throw new Error(`sendTransaction returned ${sent.status}: ${JSON.stringify(sent.errorResult ?? "")}`);
  }
  for (let i = 0; i < 40; i++) {
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return { hash: sent.hash, result: res };
    if (res.status === "FAILED") {
      throw new Error(`Transaction ${sent.hash} FAILED on-chain`);
    }
    await new Promise((r) => setTimeout(r, 1200));
  }
  throw new Error(`Timed out waiting for tx ${sent.hash}`);
}

async function main() {
  loadEnvLocal();
  const relaySecret = process.env.RELAY_SECRET_KEY;
  const facilitatorSecret = process.env.FACILITATOR_SECRET_KEY;
  const treasurySecret = process.env.TREASURY_SECRET_KEY;
  const merchantPublic = process.env.MERCHANT_PUBLIC_KEY;
  if (!relaySecret || !facilitatorSecret || !treasurySecret || !merchantPublic) {
    throw new Error("Missing Testnet keys in .env.local — run demo setup first.");
  }

  const relayKp = Keypair.fromSecret(relaySecret);
  const treasuryKp = Keypair.fromSecret(treasurySecret);
  const ownerKp = Keypair.random();
  const agentKp = Keypair.random();
  const server = new rpc.Server(STELLAR_CONFIG.rpcUrl);
  const networkPassphrase = STELLAR_CONFIG.networkPassphrase;
  const authDigestScheme = KNOWN_AUTH_DIGEST_SCHEMES[STELLAR_CONFIG.accountWasmHash]!;

  console.log("\n=== PocketCap x402 Smart-Account Spike ===\n");
  console.log("WASM hash (v0.8.0):", STELLAR_CONFIG.accountWasmHash);
  console.log("Auth digest scheme:", authDigestScheme);
  console.log("Spending-limit policy:", STELLAR_CONFIG.spendingLimitPolicyAddress);
  console.log("Owner (throwaway):", ownerKp.publicKey());
  console.log("Agent (throwaway):", agentKp.publicKey());

  // 1. Deploy throwaway smart account with owner Ed25519 signer on Default rule
  const ownerSignerStruct = createEd25519Signer(
    STELLAR_CONFIG.ed25519VerifierAddress,
    ownerKp.rawPublicKey(),
  );
  const salt = crypto.randomBytes(32);
  const relayAccount = await server.getAccount(relayKp.publicKey());

  const createContractHostFn = xdr.HostFunction.hostFunctionTypeCreateContractV2(
    new xdr.CreateContractArgsV2({
      contractIdPreimage: xdr.ContractIdPreimage.contractIdPreimageFromAddress(
        new xdr.ContractIdPreimageFromAddress({
          address: Address.fromString(relayKp.publicKey()).toScAddress(),
          salt,
        }),
      ),
      executable: xdr.ContractExecutable.contractExecutableWasm(
        Buffer.from(STELLAR_CONFIG.accountWasmHash, "hex"),
      ),
      constructorArgs: [
        xdr.ScVal.scvVec([signerToScVal(ownerSignerStruct)]),
        xdr.ScVal.scvMap([]),
      ],
    }),
  );

  const deployDraft = new TransactionBuilder(relayAccount, {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(Operation.invokeHostFunction({ func: createContractHostFn }))
    .setTimeout(30)
    .build();

  const deploySim = await server.simulateTransaction(deployDraft);
  if (!rpc.Api.isSimulationSuccess(deploySim)) {
    throw new Error(`Deploy simulation failed: ${rpc.Api.isSimulationError(deploySim) ? deploySim.error : "unknown"}`);
  }
  const deployTx = rpc.assembleTransaction(deployDraft, deploySim).build();
  deployTx.sign(relayKp);
  const deployRes = await sendAndConfirm(server, deployTx);
  const smartAccountAddress = Address.fromScVal(deploySim.result!.retval).toString();
  console.log("\n[1/4] Deployed smart account:", smartAccountAddress);
  console.log("      Deploy tx:", deployRes.hash);

  // 2. Add `pocketcap-agent` CallContract(USDC) rule with $1.00 / 24h spending_limit policy
  const agentSignerStruct = createEd25519Signer(
    STELLAR_CONFIG.ed25519VerifierAddress,
    agentKp.rawPublicKey(),
  );
  const limitParams = createSpendingLimitParams(10_000_000n, APP_CONFIG.rollingWindowLedgers);
  const accountContract = new Contract(smartAccountAddress);
  const policyParamsScVal = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("period_ledgers"),
      val: xdr.ScVal.scvU32(limitParams.period_ledgers),
    }),
    new xdr.ScMapEntry({
      key: xdr.ScVal.scvSymbol("spending_limit"),
      val: nativeToScVal(limitParams.spending_limit, { type: "i128" }),
    }),
  ]);
  const callContractCtx = createCallContractContext(STELLAR_CONFIG.usdcContractId);
  const ctxScVal = xdr.ScVal.scvVec([
    xdr.ScVal.scvSymbol(callContractCtx.tag),
    new Address(STELLAR_CONFIG.usdcContractId).toScVal(),
  ]);
  const policiesMapScVal = xdr.ScVal.scvMap([
    new xdr.ScMapEntry({
      key: new Address(STELLAR_CONFIG.spendingLimitPolicyAddress).toScVal(),
      val: policyParamsScVal,
    }),
  ]);

  const relayAcc2 = await server.getAccount(relayKp.publicKey());
  const addRuleDraft = new TransactionBuilder(relayAcc2, {
    fee: BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      accountContract.call(
        "add_context_rule",
        ctxScVal,
        xdr.ScVal.scvString(APP_CONFIG.agentRuleName),
        xdr.ScVal.scvVoid(),
        xdr.ScVal.scvVec([signerToScVal(agentSignerStruct)]),
        policiesMapScVal,
      ),
    )
    .setTimeout(30)
    .build();

  const addRuleSim = await server.simulateTransaction(addRuleDraft);
  if (!rpc.Api.isSimulationSuccess(addRuleSim)) {
    throw new Error(`add_context_rule sim failed: ${rpc.Api.isSimulationError(addRuleSim) ? addRuleSim.error : "unknown"}`);
  }

  const ownerAuthSigner = new Ed25519Signer(ownerKp, STELLAR_CONFIG.ed25519VerifierAddress);
  const addRuleExpiration = addRuleSim.latestLedger + 100;
  const signedAddRuleAuth = (addRuleSim.result?.auth ?? []).map((entry) => {
    if (entry.credentials.type === "sorobanCredentialsSourceAccount") {
      return entry;
    }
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
      addRuleExpiration,
      [0],
      authDigestScheme,
    );
    const sigBytes = ownerAuthSigner.signAuthDigest(digest.authDigest);
    const payloadScVal = xdr.ScVal.scvMap([
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("context_rule_ids"),
        val: xdr.ScVal.scvVec([xdr.ScVal.scvU32(0)]),
      }),
      new xdr.ScMapEntry({
        key: xdr.ScVal.scvSymbol("signers"),
        val: xdr.ScVal.scvMap([
          new xdr.ScMapEntry({
            key: signerToScVal(ownerAuthSigner.signer),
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
                signatureExpirationLedger: addRuleExpiration,
                signature: payloadScVal,
              }),
            )
          : xdr.SorobanCredentials.sorobanCredentialsAddress(
              new xdr.SorobanAddressCredentials({
                address: creds.address,
                nonce: creds.nonce,
                signatureExpirationLedger: addRuleExpiration,
                signature: payloadScVal,
              }),
            ),
      rootInvocation: entry.rootInvocation,
    });
  });
  const addRuleInvokeOp = addRuleDraft.operations[0] as Operation.InvokeHostFunction;
  const freshRelayAcc2 = await server.getAccount(relayKp.publicKey());
  const addRuleTx = await resimulateAndAssemble(
    { rpc: server, networkPassphrase, timeoutInSeconds: 30 },
    freshRelayAcc2,
    addRuleInvokeOp.func,
    signedAddRuleAuth,
  );
  addRuleTx.sign(relayKp);
  const addRuleRes = await sendAndConfirm(server, addRuleTx);
  console.log("[2/4] Added pocketcap-agent CallContract(USDC) rule with $1.00/24h spending limit");
  console.log("      Rule tx:", addRuleRes.hash);

  // 3. Check Treasury USDC balance & fund smart account with $1.00 USDC
  const treasuryBal = await getUsdcBalanceBaseUnits(treasuryKp.publicKey(), server);
  if (treasuryBal < 10_000_000n) {
    console.log("\n[STOP] Treasury needs Testnet USDC before settling the x402 payment.");
    console.log("       Fund this address at https://faucet.circle.com/ (Stellar Testnet):");
    console.log("      ", treasuryKp.publicKey());
    console.log("       Current balance:", treasuryBal.toString(), "base units");
    return;
  }

  const fundDraft = await buildDirectTokenTransfer(
    { rpc: server, networkPassphrase, timeoutInSeconds: 30 },
    STELLAR_CONFIG.usdcContractId,
    treasuryKp.publicKey(),
    smartAccountAddress,
    10_000_000n,
  );
  const fundAcc = await server.getAccount(treasuryKp.publicKey());
  const fundInvoke = (fundDraft.built!.operations[0] as Operation.InvokeHostFunction).func;
  const fundTx = new TransactionBuilder(fundAcc, { fee: BASE_FEE, networkPassphrase })
    .addOperation(Operation.invokeHostFunction({ func: fundInvoke }))
    .setTimeout(30)
    .build();
  const fundSim = await server.simulateTransaction(fundTx);
  if (!rpc.Api.isSimulationSuccess(fundSim)) {
    throw new Error(`Treasury transfer sim failed: ${rpc.Api.isSimulationError(fundSim) ? fundSim.error : "unknown"}`);
  }
  const assembledFund = rpc.assembleTransaction(fundTx, fundSim).build();
  assembledFund.sign(treasuryKp);
  const fundRes = await sendAndConfirm(server, assembledFund);
  console.log("[3/4] Funded smart account with $1.00 Testnet USDC");
  console.log("      Fund tx:", fundRes.hash);

  // 4. Sign & settle one real $0.05 x402 payment through our policy-aware facilitator!
  const requirements: PaymentRequirements = {
    scheme: "exact",
    network: STELLAR_CONFIG.x402Network,
    amount: "500000", // $0.05
    asset: STELLAR_CONFIG.usdcContractId,
    payTo: merchantPublic,
    maxTimeoutSeconds: 60,
    extra: { areFeesSponsored: true },
  };

  const built = await buildAndSignSmartAccountX402Payment({
    smartAccountAddress,
    agentKeypair: agentKp,
    contextRuleId: 1,
    requirements,
    rpcServer: server,
  });
  if (!built.ok) {
    throw new Error(`Agent x402 build failed: ${built.rawError}`);
  }
  console.log(`      Simulation minResourceFee: ${built.minResourceFeeStroops} stroops`);

  const facilitator = getPocketCapFacilitator({
    facilitatorSecretKey: facilitatorSecret,
    maxTransactionFeeStroops: 1_000_000,
  });
  const verifyRes = await facilitator.verify(built.paymentPayload, requirements);
  if (!verifyRes.isValid) {
    throw new Error(`Facilitator verify rejected: ${verifyRes.invalidReason} — ${verifyRes.invalidMessage ?? ""}`);
  }
  const settleRes = await facilitator.settle(built.paymentPayload, requirements);
  if (!settleRes.success) {
    throw new Error(`Facilitator settle failed: ${settleRes.errorReason} — ${settleRes.errorMessage ?? ""}`);
  }
  console.log("[4/4] Settled REAL x402 USDC payment ($0.05) via PolicyAwareExactStellarScheme!");
  console.log("      Settle tx:", settleRes.transaction);
  console.log("      Explorer: https://stellar.expert/explorer/testnet/tx/" + settleRes.transaction);
  console.log("\nContract check:", StrKey.isValidContract(smartAccountAddress));
}

main().catch((err) => {
  console.error("\nSPIKE FAILED:", err instanceof Error ? err.message : err);
  process.exit(1);
});
