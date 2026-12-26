export type ActivityActor = "you" | "agent" | "received";
export type ActivityStatus = "paid" | "blocked";

export interface ActivityItem {
  id: string;
  timestamp: string;
  actor: ActivityActor;
  status: ActivityStatus;
  title: string;
  counterparty: string;
  amountBaseUnits: string; // positive string, sign derived from actor
  txHash?: string; // omitted when blocked at simulation (never invent a hash!)
  errorCode?: number | null;
  errorMessage?: string;
}

export interface AgentAllowanceStatus {
  enabled: boolean;
  ruleId: number | null;
  ruleName: string | null;
  agentPublicKey: string | null;
  limitBaseUnits: string;
  spentInWindowBaseUnits: string;
  remainingBaseUnits: string;
  windowLedgers: number;
  validUntilLedger: number | null;
  currentLedger: number;
  expired: boolean;
}

export interface PendingApproval {
  id: string;
  serviceId: string;
  serviceName: string;
  priceBaseUnits: string;
  currentLimitBaseUnits: string;
  spentInWindowBaseUnits: string;
  proposedLimitBaseUnits: string;
  reason: string;
  ruleId: number;
  createdAt: string;
}
