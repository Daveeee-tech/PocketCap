/**
 * Copyright 2026 Jose Carlos Toscano
 * SPDX-License-Identifier: Apache-2.0
 */

export {
  BALANCE_MOVING_TOPICS,
  COLD_FEE_MEASURED_STROOPS,
  DEFAULT_COLD_FEE_CAP_STROOPS,
  DEFAULT_WARM_FEE_CAP_STROOPS,
  INVALID_REASON,
  REFERENCE_MAX_TRANSACTION_FEE_STROOPS,
  WARM_FEE_MEASURED_MIN_STROOPS,
  WARM_FEE_MEASURED_STROOPS,
  WARM_FEE_OBSERVED_SETTLEMENT_STROOPS,
} from "./constants";
export type { BalanceMovingTopic } from "./constants";

export { classifySimulationEvents, rejectionMessage } from "./classify";
export {
  contractAddressBase,
  decodeMuxedContract,
  encodeMuxedContract,
  sameTransferRecipient,
} from "./muxed";
export type { MuxedContract } from "./muxed";
export type {
  ClassifiedSimulationEvent,
  ClassificationSummary,
  ClassifyContext,
  EventClassification,
  SimulationEventView,
} from "./classify";

// env.ts omitted in vendored verifier subset

export {
  assertStroops,
  evaluateSettlementFee,
  parseFeeProfileName,
  resolveFeeProfile,
} from "./fees";
export type { FeeDecision, FeeProfileConfig, FeeProfileName, ResolvedFeeProfile } from "./fees";

export { parseDiagnosticEvent } from "./parse-event";
export { normalizePolicyContracts, normalizePolicyEventTopics, parseCsv } from "./policy-config";

export { filterSimulationEvents, PolicyAwareExactStellarScheme } from "./scheme";
export type { PolicyAwareSchemeOptions } from "./scheme";
