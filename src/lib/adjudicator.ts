import {
  DisputeCase,
  EVIDENCE_COSTS,
  EvidenceKey,
  MAX_PACKET_ARTIFACTS,
} from "@/data/disputes";

export interface CheckedRule {
  evidenceKey: EvidenceKey;
  ruleLabel: string;
  passed: boolean;
}

export interface AdjudicationResult {
  verdict: "WON" | "LOST";
  amountDelta: number;
  evidenceCostUsd: number;
  netDelta: number;
  bankReason: string;
  missingEvidence: EvidenceKey[];
  checkedRules: CheckedRule[];
  policyVersion: string;
  isPolicyShiftRejection: boolean;
}

const RULE_LABELS: Record<EvidenceKey, string> = {
  order_invoice: "Order Invoice",
  delivery_receipt: "Delivery Receipt",
  avs_match: "AVS Billing Match",
  ip_login_log: "IP & Session Log",
  prior_undisputed_order: "Prior Undisputed Order",
  three_ds_token: "3DS Auth Token",
  signed_carrier_pod: "Signed Carrier POD",
  prior_fraud_link: "Cross-Dispute Fraud Link",
};

/**
 * Deterministic Card-Issuer Adjudicator.
 * Evaluates submitted evidence packets against transparent bank-specific rules,
 * enforces a strict 4-artifact packet limit, and calculates real evidence pull costs.
 */
export function evaluateDispute(
  dispute: DisputeCase,
  selectedEvidence: EvidenceKey[],
  chaseQ4PolicyShift: boolean
): AdjudicationResult {
  const uniqueSelected = Array.from(new Set(selectedEvidence));
  const evidenceCostUsd = uniqueSelected.reduce(
    (sum, key) => sum + (EVIDENCE_COSTS[key] ?? 0),
    0
  );

  // Enforce network packet size cap so "dump everything" is never a valid strategy
  if (uniqueSelected.length > MAX_PACKET_ARTIFACTS) {
    return {
      verdict: "LOST",
      amountDelta: -dispute.amount,
      evidenceCostUsd,
      netDelta: -dispute.amount - evidenceCostUsd,
      bankReason: `${dispute.bank} auto-rejected representment: packet exceeded maximum ${MAX_PACKET_ARTIFACTS}-artifact limit (${uniqueSelected.length} submitted).`,
      missingEvidence: [],
      checkedRules: [],
      policyVersion: "Issuer Packet Size Limit",
      isPolicyShiftRejection: false,
    };
  }

  const submitted = new Set<EvidenceKey>(uniqueSelected);
  let requiredKeys: EvidenceKey[] = [];
  let policyVersion = "Standard Issuer Ruleset v1.0";

  if (dispute.bank === "Chase" && dispute.reasonCode === "10.4") {
    if (chaseQ4PolicyShift && dispute.amount > 1000) {
      policyVersion = "Chase Visa 10.4 High-Value Policy (Orders > $1,000)";
      requiredKeys = [
        "avs_match",
        "ip_login_log",
        "three_ds_token",
        "signed_carrier_pod",
      ];
    } else {
      policyVersion = "Chase Visa 10.4 Standard Policy";
      requiredKeys = ["delivery_receipt", "avs_match", "ip_login_log"];
    }
  } else if (dispute.bank === "Amex" && dispute.reasonCode === "C08") {
    policyVersion = "Amex C08 Repeat-Dispute Verification";
    requiredKeys = ["delivery_receipt", "prior_fraud_link"];
  } else {
    requiredKeys = ["delivery_receipt", "avs_match"];
  }

  const checkedRules: CheckedRule[] = requiredKeys.map((key) => ({
    evidenceKey: key,
    ruleLabel: RULE_LABELS[key],
    passed: submitted.has(key),
  }));

  const missingEvidence = checkedRules
    .filter((r) => !r.passed)
    .map((r) => r.evidenceKey);

  if (missingEvidence.length === 0) {
    return {
      verdict: "WON",
      amountDelta: dispute.amount,
      evidenceCostUsd,
      netDelta: dispute.amount - evidenceCostUsd,
      bankReason: `${dispute.bank} upheld merchant representment under ${policyVersion}. All ${requiredKeys.length} required evidence checks passed (evidence pull cost: $${evidenceCostUsd}).`,
      missingEvidence: [],
      checkedRules,
      policyVersion,
      isPolicyShiftRejection: false,
    };
  }

  const missingLabels = missingEvidence.map((k) => RULE_LABELS[k]).join(", ");
  const passedLabels = checkedRules
    .filter((r) => r.passed)
    .map((r) => r.ruleLabel);
  const allRequiredLabels = requiredKeys.map((k) => RULE_LABELS[k]).join(", ");

  if (
    dispute.bank === "Chase" &&
    dispute.reasonCode === "10.4" &&
    chaseQ4PolicyShift &&
    dispute.amount > 1000 &&
    (missingEvidence.includes("three_ds_token") ||
      missingEvidence.includes("signed_carrier_pod"))
  ) {
    return {
      verdict: "LOST",
      amountDelta: -dispute.amount,
      evidenceCostUsd,
      netDelta: -dispute.amount - evidenceCostUsd,
      bankReason: `Representment declined by Chase High-Value Dispute Desk (${policyVersion}). Effective immediately for Visa 10.4 disputes over $1,000, Chase requires the exact four-artifact set: ${allRequiredLabels} (Order Invoice and Delivery Receipt alone do not satisfy high-value requirements). This packet lacked ${missingLabels}.`,
      missingEvidence,
      checkedRules,
      policyVersion,
      isPolicyShiftRejection: true,
    };
  }

  return {
    verdict: "LOST",
    amountDelta: -dispute.amount,
    evidenceCostUsd,
    netDelta: -dispute.amount - evidenceCostUsd,
    bankReason: `Representment declined by ${dispute.bank} Dispute Resolution (${policyVersion}). To uphold a ${dispute.bank} Reason ${dispute.reasonCode} rebuttal, the complete required evidence set is: ${allRequiredLabels}. ${passedLabels.length > 0 ? `Accepted from your submission: ${passedLabels.join(", ")}. ` : ""}Not provided: ${missingLabels}.`,
    missingEvidence,
    checkedRules,
    policyVersion,
    isPolicyShiftRejection: false,
  };
}
