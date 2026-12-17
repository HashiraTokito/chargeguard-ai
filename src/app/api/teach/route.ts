import { NextResponse } from "next/server";
import { teachCustomRejection } from "@/lib/agent";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { bankId, rawBankLetter } = body || {};

    if (!bankId || typeof bankId !== "string") {
      return NextResponse.json(
        { ok: false, error: "Missing bankId." },
        { status: 400 }
      );
    }
    if (!rawBankLetter || typeof rawBankLetter !== "string" || !rawBankLetter.trim()) {
      return NextResponse.json(
        { ok: false, error: "Paste a bank rejection letter first." },
        { status: 400 }
      );
    }

    const trace = await teachCustomRejection(bankId, rawBankLetter);
    return NextResponse.json({ ok: true, trace });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Failed to retain custom bank rejection",
      },
      { status: 500 }
    );
  }
}
