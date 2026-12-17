import { DisputeCase, EvidenceKey } from "@/data/disputes";

export interface CheckedRule {
  evidenceKey: EvidenceKey;
  ruleLabel: string;
  passed: boolean;
}

export interface AdjudicationResult {
  verdict: "WON" | "LOST";
  amountDelta: number;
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
 * including a toggleable Chase Q4 Policy Shift for orders > $1,000.
 */
export function evaluateDispute(
  dispute: DisputeCase,
  selectedEvidence: EvidenceKey[],
  chaseQ4PolicyShift: boolean
): AdjudicationResult {
  const submitted = new Set<EvidenceKey>(selectedEvidence);

  let requiredKeys: EvidenceKey[] = [];
  let policyVersion = "Standard Issuer Ruleset v1.0";
  let isPolicyShiftRejection = false;

  if (dispute.bank === "Chase" && dispute.reasonCode === "10.4") {
    if (chaseQ4PolicyShift && dispute.amount > 1000) {
      policyVersion = "Chase Q4 High-Value Policy (Orders > $1,000)";
      requiredKeys = [
        "avs_match",
        "ip_login_log",
        "three_ds_token",
        "signed_carrier_pod",
      ];
    } else {
      policyVersion = "Chase Reason 10.4 Standard Policy";
      requiredKeys = ["delivery_receipt", "avs_match", "ip_login_log"];
    }
  } else if (dispute.bank === "Amex" && dispute.reasonCode === "13.1") {
    policyVersion = "Amex Reason 13.1 Repeat-Dispute Verification";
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
      bankReason: `${dispute.bank} upheld merchant representment under ${policyVersion}. All ${requiredKeys.length} required evidence checks passed.`,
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
      bankReason: `POLICY UPDATE REJECTION (${policyVersion}): Chase now rejects AVS+IP-only packets for Reason 10.4 orders over $1,000. Missing mandatory evidence: ${missingLabels}.`,
      missingEvidence,
      checkedRules,
      policyVersion,
      isPolicyShiftRejection: true,
    };
  }

  return {
    verdict: "LOST",
    amountDelta: -dispute.amount,
    bankReason: `${dispute.bank} rejected representment under ${policyVersion}. Insufficient evidence — missing mandatory fields: ${missingLabels}.`,
    missingEvidence,
    checkedRules,
    policyVersion,
    isPolicyShiftRejection: false,
  };
}
