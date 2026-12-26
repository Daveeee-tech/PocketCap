import { rpc, Address, Contract, nativeToScVal, scValToNative, TransactionBuilder, BASE_FEE, Keypair } from "@stellar/stellar-sdk";
import { STELLAR_CONFIG } from "@/lib/config";

export function createRpcServer(): rpc.Server {
  return new rpc.Server(STELLAR_CONFIG.rpcUrl, {
    allowHttp: STELLAR_CONFIG.rpcUrl.startsWith("http://"),
  });
}

export async function getLatestLedgerSequence(server = createRpcServer()): Promise<number> {
  const latest = await server.getLatestLedger();
  return latest.sequence;
}

/**
 * Reads the real on-chain USDC balance (7-decimal base units) for any G... or C... address
 * via a read-only Soroban simulation of the USDC contract's `balance(address)`.
 */
export async function getUsdcBalanceBaseUnits(
  address: string,
  server = createRpcServer(),
): Promise<bigint> {
  const sourceKeypair = Keypair.random();
  const sourceAccount = {
    accountId: () => sourceKeypair.publicKey(),
    sequenceNumber: () => "0",
    incrementSequenceNumber: () => {},
  };
  const contract = new Contract(STELLAR_CONFIG.usdcContractId);
  const tx = new TransactionBuilder(sourceAccount, {
    fee: BASE_FEE,
    networkPassphrase: STELLAR_CONFIG.networkPassphrase,
  })
    .addOperation(contract.call("balance", new Address(address).toScVal()))
    .setTimeout(30)
    .build();

  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result?.retval) {
    const errText = rpc.Api.isSimulationError(sim) ? sim.error : "Simulation failed";
    throw new Error(`Could not read USDC balance: ${errText}`);
  }
  const value = scValToNative(sim.result.retval);
  if (typeof value === "bigint") return value;
  if (typeof value === "number") return BigInt(value);
  return BigInt(String(value));
}

export function buildAmountScVal(amountBaseUnits: bigint) {
  return nativeToScVal(amountBaseUnits, { type: "i128" });
}
