import { NextResponse } from "next/server";
import { DEMO_DISPUTES } from "@/data/disputes";
import { runDisputeAgent } from "@/lib/agent";

export async function POST(request: Request) {
  try {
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
