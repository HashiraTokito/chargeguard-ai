import { NextResponse } from "next/server";
import { teachCustomRejection } from "@/lib/agent";
import {
  checkIpRateLimit,
  MAX_TEACH_LETTER_CHARS,
} from "@/lib/rateLimit";

export async function POST(request: Request) {
  try {
    const rl = checkIpRateLimit(request, "teach", 30, 10 * 60 * 1000);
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
    if (rawBankLetter.trim().length > MAX_TEACH_LETTER_CHARS) {
      return NextResponse.json(
        {
          ok: false,
          error: `Rejection letter exceeds ${MAX_TEACH_LETTER_CHARS} characters.`,
        },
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
