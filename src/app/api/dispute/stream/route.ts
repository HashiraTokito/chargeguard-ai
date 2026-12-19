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
  const rl = checkIpRateLimit(request, "dispute-run", 60, 10 * 60 * 1000);
  if (!rl.allowed) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: `Rate limit exceeded. Try again in ${rl.retryAfterSec}s.`,
      }),
      {
        status: 429,
        headers: {
          "Content-Type": "application/json",
          "Retry-After": String(rl.retryAfterSec),
        },
      }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) || {};
  } catch {
    return new Response(JSON.stringify({ ok: false, error: "Invalid JSON body" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  const {
    disputeId,
    customDispute,
    bankId,
    memoryEnabled,
    chaseQ4PolicyShift,
  } = body;

  let dispute: DisputeCase | undefined = DEMO_DISPUTES.find(
    (d) => d.id === disputeId
  );

  if (!dispute && customDispute && typeof customDispute === "object") {
    const cd = customDispute as Record<string, unknown>;
    const bank = ALLOWED_BANKS.has(String(cd.bank))
      ? (String(cd.bank) as "Chase" | "Amex" | "Citi")
      : "Chase";
    const reasonCode = ALLOWED_REASONS.has(String(cd.reasonCode))
      ? (String(cd.reasonCode) as "10.4" | "C08")
      : "10.4";
    dispute = buildCustomDispute({
      id: typeof cd.id === "string" ? cd.id.slice(0, 40) : undefined,
      stepNumber: typeof cd.stepNumber === "number" ? cd.stepNumber : 6,
      bank,
      reasonCode,
      amount: Number(cd.amount) || 500,
      customerName: String(cd.customerName || "Custom Customer").slice(0, 80),
      customerEmail: String(cd.customerEmail || "customer@example.com").slice(0, 120),
      shippingAddress: String(cd.shippingAddress || "100 Main St, Austin, TX 78701").slice(0, 160),
      deviceId: String(cd.deviceId || "dev_custom_01").slice(0, 60),
      claimStatement: String(cd.claimStatement || "").slice(0, 400),
    });
  }

  if (!dispute) {
    return new Response(
      JSON.stringify({ ok: false, error: `Unknown disputeId: ${String(disputeId)}` }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  if (!bankId || typeof bankId !== "string") {
    return new Response(
      JSON.stringify({ ok: false, error: "Missing bankId — click Reset Demo first." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const bankCap = checkAndIncrementBankRuns(bankId, 1);
  if (!bankCap.allowed) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: `Session run cap reached (${MAX_RUNS_PER_BANK} runs per bank). Click Reset Demo to start a fresh bank.`,
      }),
      { status: 429, headers: { "Content-Type": "application/json" } }
    );
  }

  const resolvedDispute = dispute;
  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(JSON.stringify(payload) + "\n"));
      };

      try {
        const result = await runDisputeAgent({
          dispute: resolvedDispute,
          bankId,
          memoryEnabled: Boolean(memoryEnabled),
          chaseQ4PolicyShift: Boolean(chaseQ4PolicyShift),
          onProgress: (event) => {
            send({ type: "progress", event });
          },
        });
        send({ type: "done", ok: true, result });
      } catch (err) {
        send({
          type: "error",
          ok: false,
          error: err instanceof Error ? err.message : "Agent execution failed",
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
    },
  });
}
