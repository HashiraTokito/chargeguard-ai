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
  order_invoice: "Itemized Order Invoice",
  delivery_receipt: "Carrier Delivery Confirmation",
  avs_match: "AVS Billing Street & ZIP Match",
  ip_login_log: "Authenticated IP / Session Log",
  prior_undisputed_order: "Prior Undisputed Customer Order",
  three_ds_token: "3DSv2 Authentication Token (CAVV)",
  signed_carrier_pod: "Signed Carrier Proof of Delivery (POD)",
  prior_fraud_link: "Cross-Dispute Friendly-Fraud Entity Link",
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
  let isPolicyShiftRejection = false;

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

  const missingLabels = missingEvidence.map((k) => RULE_LABELS[k]).join(" + ");

  if (
    dispute.bank === "Chase" &&
    dispute.reasonCode === "10.4" &&
    chaseQ4PolicyShift &&
    dispute.amount > 1000 &&
    (missingEvidence.includes("three_ds_token") ||
      missingEvidence.includes("signed_carrier_pod"))
  ) {
    isPolicyShiftRejection = true;
    return {
      verdict: "LOST",
      amountDelta: -dispute.amount,
      evidenceCostUsd,
      netDelta: -dispute.amount - evidenceCostUsd,
      bankReason: `Notice of Representment Denial (${policyVersion}): Effective immediately, Chase rejects packets without 3DSv2 authentication and signed carrier POD for Reason 10.4 disputes exceeding $1,000. Missing: ${missingLabels}.`,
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
    bankReason: `Notice of Representment Denial (${policyVersion}): Evidence submitted was insufficient for ${dispute.bank} Reason ${dispute.reasonCode}. Missing required documentation: ${missingLabels}.`,
    missingEvidence,
    checkedRules,
    policyVersion,
    isPolicyShiftRejection: false,
  };
}
