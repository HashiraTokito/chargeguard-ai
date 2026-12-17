import { NextResponse } from "next/server";
import { DEMO_DISPUTES } from "@/data/disputes";
import { runDisputeAgent } from "@/lib/agent";
import {
  checkAndIncrementBankRuns,
  checkIpRateLimit,
  MAX_RUNS_PER_BANK,
} from "@/lib/rateLimit";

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
      bankId,
      memoryEnabled,
      chaseQ4PolicyShift,
      compareMode,
    } = body || {};

    const dispute = DEMO_DISPUTES.find((d) => d.id === disputeId);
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
