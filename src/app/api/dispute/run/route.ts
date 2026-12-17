import { NextResponse } from "next/server";
import {
  buildCustomDispute,
  DEMO_DISPUTES,
  DisputeCase,
} from "@/data/disputes";
import { runDisputeAgent } from "@/lib/agent";
import {
  checkAndIncrementBankRuns,
  checkIpRateLimit,
  MAX_RUNS_PER_BANK,
} from "@/lib/rateLimit";

const ALLOWED_BANKS = new Set(["Chase", "Amex", "Citi"]);
const ALLOWED_REASONS = new Set(["10.4", "C08"]);

export async function POST(request: Request) {
  try {
    const rl = checkIpRateLimit(request, "dispute-run", 60, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.`,
        },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const body = await request.json();
    const {
      disputeId,
      customDispute,
      bankId,
      memoryEnabled,
      chaseQ4PolicyShift,
      compareMode,
    } = body || {};

    let dispute: DisputeCase | undefined = DEMO_DISPUTES.find(
      (d) => d.id === disputeId
    );

    if (!dispute && customDispute && typeof customDispute === "object") {
      const bank = ALLOWED_BANKS.has(customDispute.bank)
        ? (customDispute.bank as "Chase" | "Amex" | "Citi")
        : "Chase";
      const reasonCode = ALLOWED_REASONS.has(customDispute.reasonCode)
        ? (customDispute.reasonCode as "10.4" | "C08")
        : "10.4";
      dispute = buildCustomDispute({
        id:
          typeof customDispute.id === "string"
            ? customDispute.id.slice(0, 40)
            : undefined,
        stepNumber:
          typeof customDispute.stepNumber === "number"
            ? customDispute.stepNumber
            : 6,
        bank,
        reasonCode,
        amount: Number(customDispute.amount) || 500,
        customerName: String(customDispute.customerName || "Custom Customer").slice(0, 80),
        customerEmail: String(customDispute.customerEmail || "customer@example.com").slice(0, 120),
        shippingAddress: String(customDispute.shippingAddress || "100 Main St, Austin, TX 78701").slice(0, 160),
        deviceId: String(customDispute.deviceId || "dev_custom_01").slice(0, 60),
        claimStatement: String(customDispute.claimStatement || "").slice(0, 400),
      });
    }

    if (!dispute) {
      return NextResponse.json(
        { ok: false, error: `Unknown disputeId: ${disputeId}` },
        { status: 400 }
      );
    }

    if (!bankId || typeof bankId !== "string") {
      return NextResponse.json(
        { ok: false, error: "Missing bankId — click Reset Demo first." },
        { status: 400 }
      );
    }

    const bankCap = checkAndIncrementBankRuns(bankId, compareMode ? 2 : 1);
    if (!bankCap.allowed) {
      return NextResponse.json(
        {
          ok: false,
          error: `Session run cap reached (${MAX_RUNS_PER_BANK} runs per bank). Click Reset Demo to start a fresh bank.`,
        },
        { status: 429 }
      );
    }

    if (compareMode) {
      const [baseline, withMemory] = await Promise.all([
        runDisputeAgent({
          dispute,
          bankId,
          memoryEnabled: false,
          chaseQ4PolicyShift: Boolean(chaseQ4PolicyShift),
          skipRetain: true,
        }),
        runDisputeAgent({
          dispute,
          bankId,
          memoryEnabled: true,
          chaseQ4PolicyShift: Boolean(chaseQ4PolicyShift),
        }),
      ]);

      return NextResponse.json({
        ok: true,
        compareMode: true,
        baseline,
        result: withMemory,
      });
    }

    const result = await runDisputeAgent({
      dispute,
      bankId,
      memoryEnabled: Boolean(memoryEnabled),
      chaseQ4PolicyShift: Boolean(chaseQ4PolicyShift),
    });

    return NextResponse.json({ ok: true, result });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Agent execution failed",
      },
      { status: 500 }
    );
  }
}
