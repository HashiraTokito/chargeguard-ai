import { NextResponse } from "next/server";
import { buildCustomDispute } from "@/data/disputes";
import { checkIpRateLimit } from "@/lib/rateLimit";

/**
 * Stripe-compatible webhook ingestion endpoint (`charge.dispute.created`).
 * Parses incoming Stripe-shaped JSON into a live ChargeGuard DisputeCase.
 */
export async function POST(request: Request) {
  const rl = checkIpRateLimit(request, "webhook-stripe", 40, 10 * 60 * 1000);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  try {
    const body = await request.json();
    const eventType = String(body?.type || "charge.dispute.created");
    const obj = body?.data?.object || body || {};

    const rawBank = String(obj.issuing_bank || obj.bank || "Chase");
    const bank: "Chase" | "Amex" | "Citi" =
      rawBank === "Amex" || rawBank === "Citi" ? rawBank : "Chase";

    const rawReason = String(obj.reason_code || obj.reasonCode || "10.4");
    const reasonCode: "10.4" | "C08" = rawReason === "C08" ? "C08" : "10.4";

    // Stripe amounts are in cents when `amount_cents` is provided, else USD
    const amountUsd =
      typeof obj.amount_cents === "number"
        ? Math.round(obj.amount_cents / 100)
        : Number(obj.amount) || 1250;

    const dispute = buildCustomDispute({
      id:
        typeof obj.id === "string" && obj.id.trim()
          ? obj.id.trim().slice(0, 40)
          : `dp_wh_${Date.now().toString().slice(-4)}`,
      stepNumber: Number(obj.stepNumber) || 6,
      bank,
      reasonCode,
      amount: amountUsd,
      customerName: String(obj.customer_name || "Stripe Cardholder").slice(0, 80),
      customerEmail: String(obj.customer_email || "buyer@example.com").slice(0, 120),
      shippingAddress: String(
        obj.shipping_address || "100 Congress Ave, Austin, TX 78701"
      ).slice(0, 160),
      deviceId: String(obj.device_id || "dev_stripe_wh").slice(0, 60),
      claimStatement: String(
        obj.claim_statement ||
          `Incoming Stripe webhook (${eventType}): cardholder disputed $${amountUsd.toLocaleString()} charge under ${bank} ${reasonCode}.`
      ).slice(0, 400),
    });

    dispute.title = `Webhook: ${bank} ${reasonCode}`;
    dispute.subtitle = `${eventType} • ${dispute.customerName}`;

    return NextResponse.json({
      ok: true,
      eventType,
      receivedAt: new Date().toISOString(),
      dispute,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Invalid Stripe webhook payload",
      },
      { status: 400 }
    );
  }
}
