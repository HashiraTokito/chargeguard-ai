import { NextResponse } from "next/server";
import { seedHistoricalFraudMemory } from "@/lib/agent";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const bankId =
      typeof body.bankId === "string" && body.bankId.trim().length > 0
        ? body.bankId.trim()
        : `chargeguard-demo-${Date.now()}`;

    const trace = await seedHistoricalFraudMemory(bankId);

    return NextResponse.json({
      ok: true,
      bankId,
      trace,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Failed to seed Hindsight bank",
      },
      { status: 500 }
    );
  }
}
