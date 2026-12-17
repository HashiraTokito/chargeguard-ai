export type EvidenceKey =
  | "order_invoice"
  | "delivery_receipt"
  | "avs_match"
  | "ip_login_log"
  | "prior_undisputed_order"
  | "three_ds_token"
  | "signed_carrier_pod"
  | "prior_fraud_link";

export interface EvidenceArtifact {
  key: EvidenceKey;
  label: string;
  costUsd: number;
  turnaround: string;
  summary: string;
  requiresMemoryDiscovery?: boolean;
}

export interface DisputeCase {
  id: string;
  stepNumber: number;
  title: string;
  subtitle: string;
  recommendedMemory: boolean;
  recommendedPolicyShift: boolean;
  amount: number;
  bank: "Chase" | "Amex" | "Citi";
  reasonCode: "10.4" | "C08";
  reasonLabel: string;
  orderId: string;
  orderDate: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  deviceId: string;
  ipAddress: string;
  claimStatement: string;
  availableEvidence: EvidenceArtifact[];
}

export const MAX_PACKET_ARTIFACTS = 4;

export const EVIDENCE_COSTS: Record<EvidenceKey, number> = {
  order_invoice: 0,
  delivery_receipt: 0,
  prior_fraud_link: 0,
  prior_undisputed_order: 10,
  avs_match: 15,
  ip_login_log: 20,
  signed_carrier_pod: 35,
  three_ds_token: 45,
};

export const SEED_HISTORICAL_MEMORY = {
  id: "dp_hist_091",
  timestamp: "2026-11-25T16:10:00Z",
  content:
    "Closed dispute record (2026-11-25): Dispute dp_hist_091 with Amex (Reason Code C08 — Goods/Services Not Received) for $740. Cardholder email was r.verma.old@gmail.com, shipping address Apt 4B, 812 Pine St, Austin, TX 78701, device fingerprint dev_991a_ios, IP 172.58.114.22. Outcome: WON as confirmed friendly fraud after carrier logs and device telemetry proved active use post-delivery.",
};

export const DEMO_DISPUTES: DisputeCase[] = [
  {
    id: "dp_001",
    stepNumber: 1,
    title: "Cold Baseline (Memory OFF)",
    subtitle: "Stateless LLM minimizes pull cost on Visa/Chase 10.4",
    recommendedMemory: false,
    recommendedPolicyShift: false,
    amount: 1450,
    bank: "Chase",
    reasonCode: "10.4",
    reasonLabel: "Visa 10.4 — Other Fraud (Card-Absent)",
    orderId: "ORD-90412",
    orderDate: "2026-12-03",
    customerName: "Marcus Carter",
    customerEmail: "m.carter@northstar.io",
    shippingAddress: "742 Evergreen Terrace, Seattle, WA 98101",
    deviceId: "dev_442c_mac",
    ipAddress: "98.232.44.19",
    claimStatement:
      "Cardholder claims they did not authorize this $1,450 online hardware order.",
    availableEvidence: [
      {
        key: "order_invoice",
        label: "Order Invoice",
        costUsd: 0,
        turnaround: "Instant",
        summary: "Itemized receipt for $1,450 Studio Display Dock (ORD-90412)",
      },
      {
        key: "delivery_receipt",
        label: "Delivery Receipt",
        costUsd: 0,
        turnaround: "Instant",
        summary: "UPS tracking #1Z999AA10123456784 marked Delivered Dec 5",
      },
      {
        key: "avs_match",
        label: "AVS Billing Match",
        costUsd: 15,
        turnaround: "Gateway API ($15)",
        summary: "AVS Code Y — Full street & ZIP match on Visa card ending 4421",
      },
      {
        key: "ip_login_log",
        label: "IP & Session Log",
        costUsd: 20,
        turnaround: "SIEM Audit ($20)",
        summary: "Authenticated checkout from 98.232.44.19 (Seattle, WA) matching billing city",
      },
      {
        key: "three_ds_token",
        label: "3DS Auth Token",
        costUsd: 45,
        turnaround: "ACS Pull ($45)",
        summary: "3DSv2 CAVV token verified (ECI 05) at checkout",
      },
      {
        key: "signed_carrier_pod",
        label: "Signed Carrier POD",
        costUsd: 35,
        turnaround: "Carrier Fee ($35 / 2d)",
        summary: "UPS Proof of Delivery signed by M. Carter at front desk",
      },
    ],
  },
  {
    id: "dp_002",
    stepNumber: 2,
    title: "Negative Memory Applied",
    subtitle: "Hindsight recalls Dispute #1's Chase rejection and upgrades packet",
    recommendedMemory: true,
    recommendedPolicyShift: false,
    amount: 2100,
    bank: "Chase",
    reasonCode: "10.4",
    reasonLabel: "Visa 10.4 — Other Fraud (Card-Absent)",
    orderId: "ORD-90887",
    orderDate: "2026-12-08",
    customerName: "David Okafor",
    customerEmail: "d.okafor@brightline.co",
    shippingAddress: "1900 Market St, Suite 400, Philadelphia, PA 19103",
    deviceId: "dev_718k_win",
    ipAddress: "73.162.88.104",
    claimStatement:
      "Cardholder disputes $2,100 enterprise license + hardware bundle as unauthorized.",
    availableEvidence: [
      {
        key: "order_invoice",
        label: "Order Invoice",
        costUsd: 0,
        turnaround: "Instant",
        summary: "Itemized receipt for $2,100 Pro Workstation Kit (ORD-90887)",
      },
      {
        key: "delivery_receipt",
        label: "Delivery Receipt",
        costUsd: 0,
        turnaround: "Instant",
        summary: "FedEx tracking #774102938471 marked Delivered Dec 10",
      },
      {
        key: "avs_match",
        label: "AVS Billing Match",
        costUsd: 15,
        turnaround: "Gateway API ($15)",
        summary: "AVS Code Y — Exact billing address & ZIP match (Chase Visa 8810)",
      },
      {
        key: "ip_login_log",
        label: "IP & Session Log",
        costUsd: 20,
        turnaround: "SIEM Audit ($20)",
        summary: "Logged-in customer session from 73.162.88.104 (Philadelphia, PA)",
      },
      {
        key: "prior_undisputed_order",
        label: "Prior Undisputed Order",
        costUsd: 10,
        turnaround: "ERP Export ($10)",
        summary: "Previous $620 order (ORD-84102) paid & undisputed 45 days earlier",
      },
      {
        key: "three_ds_token",
        label: "3DS Auth Token",
        costUsd: 45,
        turnaround: "ACS Pull ($45)",
        summary: "3DSv2 authentication cryptogram verified at checkout",
      },
      {
        key: "signed_carrier_pod",
        label: "Signed Carrier POD",
        costUsd: 35,
        turnaround: "Carrier Fee ($35 / 2d)",
        summary: "FedEx signature capture on file by D. Okafor",
      },
    ],
  },
  {
    id: "dp_003",
    stepNumber: 3,
    title: "Cross-Dispute Fraud Ring",
    subtitle: "Brand-new email, same apartment & device on Amex C08",
    recommendedMemory: true,
    recommendedPolicyShift: false,
    amount: 890,
    bank: "Amex",
    reasonCode: "C08",
    reasonLabel: "Amex C08 — Goods / Services Not Received",
    orderId: "ORD-91104",
    orderDate: "2026-12-12",
    customerName: "Rohan Verma",
    customerEmail: "r.verma.shop@gmail.com",
    shippingAddress: "Apt 4B, 812 Pine St, Austin, TX 78701",
    deviceId: "dev_991a_ios",
    ipAddress: "172.58.114.29",
    claimStatement:
      "Customer claims package worth $890 never arrived at their Austin apartment.",
    availableEvidence: [
      {
        key: "order_invoice",
        label: "Order Invoice",
        costUsd: 0,
        turnaround: "Instant",
        summary: "Itemized receipt for $890 Noise-Canceling Studio Bundle (ORD-91104)",
      },
      {
        key: "delivery_receipt",
        label: "Delivery Receipt",
        costUsd: 0,
        turnaround: "Instant",
        summary: "USPS Priority tracking #940551189922334455 delivered Dec 14 to Apt 4B",
      },
      {
        key: "ip_login_log",
        label: "IP & Session Log",
        costUsd: 20,
        turnaround: "SIEM Audit ($20)",
        summary: "Checkout from device dev_991a_ios at IP 172.58.114.29 (Austin, TX)",
      },
      {
        key: "prior_fraud_link",
        label: "Cross-Dispute Fraud Link",
        costUsd: 0,
        turnaround: "Hindsight Recall ($0)",
        summary:
          "Dynamic cross-dispute link populated from recalled historical friendly-fraud records.",
        requiresMemoryDiscovery: true,
      },
    ],
  },
  {
    id: "dp_004",
    stepNumber: 4,
    title: "Bank Policy Drift (Rule Changes Live)",
    subtitle: "Chase adds Q4 >$1,000 rules — old memory loses once",
    recommendedMemory: true,
    recommendedPolicyShift: true,
    amount: 1600,
    bank: "Chase",
    reasonCode: "10.4",
    reasonLabel: "Visa 10.4 — Other Fraud (Card-Absent)",
    orderId: "ORD-91390",
    orderDate: "2026-12-14",
    customerName: "Elena Lindqvist",
    customerEmail: "e.lindqvist@kestrel.dev",
    shippingAddress: "410 Terry Ave N, Seattle, WA 98109",
    deviceId: "dev_553m_mac",
    ipAddress: "50.35.120.88",
    claimStatement:
      "Cardholder disputes $1,600 developer hardware order as unauthorized card-absent fraud.",
    availableEvidence: [
      {
        key: "order_invoice",
        label: "Order Invoice",
        costUsd: 0,
        turnaround: "Instant",
        summary: "Itemized receipt for $1,600 Edge Compute Kit (ORD-91390)",
      },
      {
        key: "delivery_receipt",
        label: "Delivery Receipt",
        costUsd: 0,
        turnaround: "Instant",
        summary: "UPS tracking #1Z999AA10998877665 marked Delivered Dec 15",
      },
      {
        key: "avs_match",
        label: "AVS Billing Match",
        costUsd: 15,
        turnaround: "Gateway API ($15)",
        summary: "AVS Code Y — Full address & ZIP match (Chase Sapphire 3912)",
      },
      {
        key: "ip_login_log",
        label: "IP & Session Log",
        costUsd: 20,
        turnaround: "SIEM Audit ($20)",
        summary: "Authenticated session from 50.35.120.88 (Seattle, WA)",
      },
      {
        key: "three_ds_token",
        label: "3DS Auth Token",
        costUsd: 45,
        turnaround: "ACS Pull ($45)",
        summary: "3DSv2 CAVV cryptogram #3DS-88412-CH verified by issuer",
      },
      {
        key: "signed_carrier_pod",
        label: "Signed Carrier POD",
        costUsd: 35,
        turnaround: "Carrier Fee ($35 / 2d)",
        summary: "UPS signed Proof of Delivery captured by E. Lindqvist",
      },
    ],
  },
  {
    id: "dp_005",
    stepNumber: 5,
    title: "Live Relearning & Superseding Memory",
    subtitle: "Agent overrides stale habit and wins under updated Q4 rules",
    recommendedMemory: true,
    recommendedPolicyShift: true,
    amount: 1850,
    bank: "Chase",
    reasonCode: "10.4",
    reasonLabel: "Visa 10.4 — Other Fraud (Card-Absent)",
    orderId: "ORD-91502",
    orderDate: "2026-12-16",
    customerName: "Jay Patel",
    customerEmail: "j.patel@veridian.io",
    shippingAddress: "250 Brannan St, San Francisco, CA 94107",
    deviceId: "dev_802p_linux",
    ipAddress: "67.180.91.14",
    claimStatement:
      "Cardholder claims $1,850 workstation dock & GPU enclosure order was unauthorized.",
    availableEvidence: [
      {
        key: "order_invoice",
        label: "Order Invoice",
        costUsd: 0,
        turnaround: "Instant",
        summary: "Itemized receipt for $1,850 Thunderbolt GPU Dock (ORD-91502)",
      },
      {
        key: "delivery_receipt",
        label: "Delivery Receipt",
        costUsd: 0,
        turnaround: "Instant",
        summary: "FedEx tracking #774901122334 marked Delivered Dec 17",
      },
      {
        key: "avs_match",
        label: "AVS Billing Match",
        costUsd: 15,
        turnaround: "Gateway API ($15)",
        summary: "AVS Code Y — Exact street & ZIP match (Chase Ink 7740)",
      },
      {
        key: "ip_login_log",
        label: "IP & Session Log",
        costUsd: 20,
        turnaround: "SIEM Audit ($20)",
        summary: "Authenticated session from 67.180.91.14 (San Francisco, CA)",
      },
      {
        key: "three_ds_token",
        label: "3DS Auth Token",
        costUsd: 45,
        turnaround: "ACS Pull ($45)",
        summary: "3DSv2 CAVV cryptogram #3DS-99201-CH verified by Chase ACS",
      },
      {
        key: "signed_carrier_pod",
        label: "Signed Carrier POD",
        costUsd: 35,
        turnaround: "Carrier Fee ($35 / 2d)",
        summary: "FedEx direct-signature Proof of Delivery signed by J. Patel",
      },
    ],
  },
];

export interface CustomDisputeInput {
  id?: string;
  stepNumber?: number;
  bank: "Chase" | "Amex" | "Citi";
  reasonCode: "10.4" | "C08";
  amount: number;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  deviceId: string;
  claimStatement: string;
}

export function buildCustomDispute(input: CustomDisputeInput): DisputeCase {
  const id = input.id?.trim() || `dp_custom_${Date.now().toString().slice(-4)}`;
  const stepNumber = input.stepNumber ?? 6;
  const amount = Math.max(1, Math.min(100000, Math.round(Number(input.amount) || 500)));
  const reasonLabel =
    input.reasonCode === "10.4"
      ? "Visa 10.4 — Other Fraud (Card-Absent)"
      : "Amex C08 — Goods / Services Not Received";
  const today = new Date().toISOString().slice(0, 10);

  return {
    id,
    stepNumber,
    title: `Custom: ${input.bank} ${input.reasonCode}`,
    subtitle: `${input.customerName} • $${amount.toLocaleString()} live test case`,
    recommendedMemory: true,
    recommendedPolicyShift: false,
    amount,
    bank: input.bank,
    reasonCode: input.reasonCode,
    reasonLabel,
    orderId: `ORD-C${Date.now().toString().slice(-4)}`,
    orderDate: today,
    customerName: input.customerName.trim() || "Custom Customer",
    customerEmail: input.customerEmail.trim() || "customer@example.com",
    shippingAddress: input.shippingAddress.trim() || "100 Main St, Austin, TX 78701",
    deviceId: input.deviceId.trim() || "dev_custom_01",
    ipAddress: "198.51.100.42",
    claimStatement:
      input.claimStatement.trim() ||
      `Cardholder disputes $${amount.toLocaleString()} order under ${reasonLabel}.`,
    availableEvidence: [
      {
        key: "order_invoice",
        label: "Order Invoice",
        costUsd: 0,
        turnaround: "Instant",
        summary: `Itemized invoice for $${amount.toLocaleString()} custom order`,
      },
      {
        key: "delivery_receipt",
        label: "Delivery Receipt",
        costUsd: 0,
        turnaround: "Instant",
        summary: `Carrier tracking marked Delivered to ${input.shippingAddress.trim()}`,
      },
      {
        key: "avs_match",
        label: "AVS Billing Match",
        costUsd: 15,
        turnaround: "Gateway API ($15)",
        summary: `AVS Code Y — Billing street & ZIP verified (${input.bank})`,
      },
      {
        key: "ip_login_log",
        label: "IP & Session Log",
        costUsd: 20,
        turnaround: "SIEM Audit ($20)",
        summary: `Authenticated session from device ${input.deviceId.trim()}`,
      },
      {
        key: "prior_undisputed_order",
        label: "Prior Undisputed Order",
        costUsd: 10,
        turnaround: "ERP Export ($10)",
        summary: "Prior paid & undisputed order on file for this customer account",
      },
      {
        key: "three_ds_token",
        label: "3DS Auth Token",
        costUsd: 45,
        turnaround: "ACS Pull ($45)",
        summary: "3DSv2 CAVV authentication cryptogram verified by issuer ACS",
      },
      {
        key: "signed_carrier_pod",
        label: "Signed Carrier POD",
        costUsd: 35,
        turnaround: "Carrier Fee ($35 / 2d)",
        summary: `Carrier direct-signature Proof of Delivery signed by ${input.customerName.trim()}`,
      },
      {
        key: "prior_fraud_link",
        label: "Cross-Dispute Fraud Link",
        costUsd: 0,
        turnaround: "Hindsight Recall ($0)",
        summary:
          "Dynamic cross-dispute link populated from recalled historical friendly-fraud records.",
        requiresMemoryDiscovery: true,
      },
    ],
  };
}
