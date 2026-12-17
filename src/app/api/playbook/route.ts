import { NextResponse } from "next/server";
import { reflectIssuerPlaybook } from "@/lib/agent";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { bankId } = body || {};

    if (!bankId || typeof bankId !== "string") {
      return NextResponse.json(
        { ok: false, error: "Missing bankId." },
        { status: 400 }
      );
    }

    const { playbook, trace } = await reflectIssuerPlaybook(bankId);
    return NextResponse.json({ ok: true, playbook, trace });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to synthesize Hindsight Issuer Playbook",
      },
      { status: 500 }
    );
  }
}
