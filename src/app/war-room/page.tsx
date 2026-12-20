"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import Link from "next/link";
import {
  Shield,
  Brain,
  AlertTriangle,
  RotateCcw,
  Play,
  CheckCircle2,
  XCircle,
  Activity,
  Sparkles,
  FileCheck2,
  Loader2,
  Columns2,
  BookOpen,
  Send,
  History,
  Plus,
  Webhook,
  Download,
  Copy,
  Check,
  ArrowLeft,
  X,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import {
  buildCustomDispute,
  DEMO_DISPUTES,
  DisputeCase,
  EVIDENCE_COSTS,
} from "@/data/disputes";
import type {
  AgentProgressEvent,
  AgentRunResult,
  MemoryTraceEvent,
} from "@/lib/agent";

const STORAGE_KEY = "chargeguard_demo_state_v1";
const ONBOARD_KEY = "chargeguard_onboarding_dismissed_v1";

interface PersistedState {
  bankId: string;
  resultsByDispute: Record<string, AgentRunResult>;
  traces: MemoryTraceEvent[];
  playbookText: string;
  customDisputes?: DisputeCase[];
}

const SAMPLE_WEBHOOK_PAYLOADS = [
  {
    type: "charge.dispute.created",
    data: {
      object: {
        issuing_bank: "Amex",
        reason_code: "C08",
        amount_cents: 94000,
        customer_name: "Rohan V. (Webhook Alias)",
        customer_email: "r.verma.webhook@gmail.com",
        shipping_address: "Apt 4B, 812 Pine St, Austin, TX 78701",
        device_id: "dev_991a_ios",
        claim_statement:
          "Live Stripe webhook: cardholder claims $940 studio monitor bundle was never delivered.",
      },
    },
  },
  {
    type: "charge.dispute.created",
    data: {
      object: {
        issuing_bank: "Chase",
        reason_code: "10.4",
        amount_cents: 175000,
        customer_name: "Priya Nair",
        customer_email: "p.nair@cloudscale.io",
        shipping_address: "550 Howard St, San Francisco, CA 94105",
        device_id: "dev_310n_mac",
        claim_statement:
          "Live Stripe webhook: cardholder disputes $1,750 workstation order as card-absent fraud.",
      },
    },
  },
];

const PIPELINE_STAGES: Array<{
  key: AgentProgressEvent["stage"];
  label: string;
}> = [
  { key: "recall", label: "1. Hindsight Recall" },
  { key: "strategy", label: "2. Groq Strategist" },
  { key: "adjudicate", label: "3. Issuer Adjudicator" },
  { key: "retain", label: "4. Hindsight Retain" },
];

export default function DisputeWarRoom() {
  const [bankId, setBankId] = useState<string>("");
  const [seeding, setSeeding] = useState<boolean>(true);
  const [isReplayMode, setIsReplayMode] = useState<boolean>(false);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(true);
  const didInitRef = useRef<boolean>(false);
  const webhookIdxRef = useRef<number>(0);

  const [selectedDisputeId, setSelectedDisputeId] = useState<string>(
    DEMO_DISPUTES[0].id
  );
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(false);
  const [chaseQ4PolicyShift, setChaseQ4PolicyShift] = useState<boolean>(false);
  const [running, setRunning] = useState<boolean>(false);
  const [webhookLoading, setWebhookLoading] = useState<boolean>(false);
  const [copiedMd, setCopiedMd] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [pipelineState, setPipelineState] = useState<
    Partial<Record<AgentProgressEvent["stage"], AgentProgressEvent>>
  >({});

  const [resultsByDispute, setResultsByDispute] = useState<
    Record<string, AgentRunResult>
  >({});
  const [customDisputes, setCustomDisputes] = useState<DisputeCase[]>([]);
  const [showCustomForm, setShowCustomForm] = useState<boolean>(false);
  const [customBank, setCustomBank] = useState<"Chase" | "Amex" | "Citi">("Amex");
  const [customReason, setCustomReason] = useState<"10.4" | "C08">("C08");
  const [customAmount, setCustomAmount] = useState<string>("950");
  const [customName, setCustomName] = useState<string>("Rohan V. (Alias)");
  const [customEmail, setCustomEmail] = useState<string>("r.verma.burner@gmail.com");
  const [customAddress, setCustomAddress] = useState<string>(
    "Apt 4B, 812 Pine St, Austin, TX 78701"
  );
  const [customDevice, setCustomDevice] = useState<string>("dev_991a_ios");
  const [customClaim, setCustomClaim] = useState<string>(
    "Customer claims $950 audio interface never arrived."
  );
  const [compareBaseline, setCompareBaseline] =
    useState<AgentRunResult | null>(null);
  const [traces, setTraces] = useState<MemoryTraceEvent[]>([]);

  const [rightTab, setRightTab] = useState<"trace" | "playbook" | "teach">(
    "trace"
  );
  const [playbookText, setPlaybookText] = useState<string>("");
  const [reflecting, setReflecting] = useState<boolean>(false);
  const [customLetter, setCustomLetter] = useState<string>(
    "Chase Dispute Resolution Notice (Visa 10.4): Effective today, for enterprise workstation disputes, Chase requires evidence of a prior undisputed customer order in addition to AVS billing street and ZIP match and authenticated IP session logs."
  );
  const [teaching, setTeaching] = useState<boolean>(false);

  const allDisputes: DisputeCase[] = [...DEMO_DISPUTES, ...customDisputes];
  const selectedDispute: DisputeCase =
    allDisputes.find((d) => d.id === selectedDisputeId) || DEMO_DISPUTES[0];
  const activeResult = resultsByDispute[selectedDispute.id];

  const executedResults = Object.values(resultsByDispute);
  const totalRecovered = executedResults
    .filter((r) => r.adjudication.verdict === "WON")
    .reduce((sum, r) => sum + r.adjudication.amountDelta, 0);
  const totalLost = executedResults
    .filter((r) => r.adjudication.verdict === "LOST")
    .reduce((sum, r) => sum + Math.abs(r.adjudication.amountDelta), 0);
  const totalPullCost = executedResults.reduce(
    (sum, r) => sum + r.adjudication.evidenceCostUsd,
    0
  );
  const winRate =
    executedResults.length > 0
      ? Math.round(
          (executedResults.filter((r) => r.adjudication.verdict === "WON")
            .length /
            executedResults.length) *
            100
        )
      : 0;

  const seedNewBank = useCallback(async () => {
    const newBankId = `chargeguard-${Date.now()}`;
    try {
      const res = await fetch("/api/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankId: newBankId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to seed Hindsight memory bank");
      }
      setBankId(data.bankId);
      if (data.trace) {
        setTraces([data.trace]);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not initialize Hindsight bank. Check .env.local keys."
      );
    } finally {
      setSeeding(false);
    }
  }, []);

  const loadRecordedReplay = useCallback(async () => {
    setError(null);
    setCompareBaseline(null);
    setPipelineState({});
    try {
      const res = await fetch("/replay.json");
      if (!res.ok) {
        throw new Error("Could not load /replay.json");
      }
      const data = await res.json();
      setIsReplayMode(true);
      setSeeding(false);
      setResultsByDispute(data.resultsByDispute || {});
      setTraces(Array.isArray(data.traces) ? data.traces : []);
      setPlaybookText(
        typeof data.playbookText === "string" ? data.playbookText : ""
      );
      setSelectedDisputeId(DEMO_DISPUTES[0].id);
      setMemoryEnabled(DEMO_DISPUTES[0].recommendedMemory);
      setChaseQ4PolicyShift(DEMO_DISPUTES[0].recommendedPolicyShift);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load recorded replay"
      );
    }
  }, []);

  const initDemoBank = useCallback(async () => {
    setSeeding(true);
    setIsReplayMode(false);
    setError(null);
    setPipelineState({});
    setResultsByDispute({});
    setCustomDisputes([]);
    setShowCustomForm(false);
    setCompareBaseline(null);
    setPlaybookText("");
    setTraces([]);
    setSelectedDisputeId(DEMO_DISPUTES[0].id);
    setMemoryEnabled(DEMO_DISPUTES[0].recommendedMemory);
    setChaseQ4PolicyShift(DEMO_DISPUTES[0].recommendedPolicyShift);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    await seedNewBank();
  }, [seedNewBank]);

  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;

    const hydrateOrSeed = async () => {
      try {
        if (window.localStorage.getItem(ONBOARD_KEY) === "1") {
          setShowOnboarding(false);
        }
        const params = new URLSearchParams(window.location.search);
        if (params.get("replay") === "1") {
          await loadRecordedReplay();
          return;
        }
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedState>;
          if (parsed && typeof parsed.bankId === "string" && parsed.bankId.trim()) {
            setBankId(parsed.bankId);
            if (parsed.resultsByDispute && typeof parsed.resultsByDispute === "object") {
              setResultsByDispute(parsed.resultsByDispute);
            }
            if (Array.isArray(parsed.traces)) {
              setTraces(parsed.traces);
            }
            if (typeof parsed.playbookText === "string") {
              setPlaybookText(parsed.playbookText);
            }
            if (Array.isArray(parsed.customDisputes)) {
              setCustomDisputes(parsed.customDisputes);
            }
            setSeeding(false);
            return;
          }
        }
      } catch {
        // Corrupted localStorage: fall back to fresh seed
      }
      await seedNewBank();
    };

    void hydrateOrSeed();
  }, [seedNewBank, loadRecordedReplay]);

  useEffect(() => {
    if (!bankId || isReplayMode) return;
    try {
      const payload: PersistedState = {
        bankId,
        resultsByDispute,
        traces,
        playbookText,
        customDisputes,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota/storage errors
    }
  }, [
    bankId,
    resultsByDispute,
    traces,
    playbookText,
    customDisputes,
    isReplayMode,
  ]);

  function handleDismissOnboarding() {
    setShowOnboarding(false);
    try {
      window.localStorage.setItem(ONBOARD_KEY, "1");
    } catch {
      // Ignore
    }
  }

  function handleAddCustomDispute(e: React.FormEvent) {
    e.preventDefault();
    const next = buildCustomDispute({
      stepNumber: allDisputes.length + 1,
      bank: customBank,
      reasonCode: customReason,
      amount: Number(customAmount) || 500,
      customerName: customName,
      customerEmail: customEmail,
      shippingAddress: customAddress,
      deviceId: customDevice,
      claimStatement: customClaim,
    });
    setCustomDisputes((prev) => [...prev, next]);
    setSelectedDisputeId(next.id);
    setMemoryEnabled(true);
    setShowCustomForm(false);
    setCompareBaseline(null);
    setError(null);
  }

  async function handleSimulateWebhook() {
    setWebhookLoading(true);
    setError(null);
    const sample =
      SAMPLE_WEBHOOK_PAYLOADS[
        webhookIdxRef.current % SAMPLE_WEBHOOK_PAYLOADS.length
      ];
    webhookIdxRef.current += 1;

    try {
      const res = await fetch("/api/webhook/stripe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...sample,
          data: {
            object: {
              ...sample.data.object,
              stepNumber: allDisputes.length + 1,
            },
          },
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.dispute) {
        throw new Error(data.error || "Webhook simulation failed");
      }
      const incoming: DisputeCase = data.dispute;
      setCustomDisputes((prev) => [...prev, incoming]);
      setSelectedDisputeId(incoming.id);
      setMemoryEnabled(true);
      setCompareBaseline(null);
      setTraces((prev) => [
        {
          id: `trace_wh_${Date.now()}`,
          timestamp: data.receivedAt || new Date().toISOString(),
          operation: "SEED",
          queryOrSummary: `Webhook received: ${data.eventType} (${incoming.id} — ${incoming.bank} ${incoming.reasonCode}, $${incoming.amount.toLocaleString()})`,
          details: `${incoming.customerName} (${incoming.customerEmail}) • ${incoming.shippingAddress} • ${incoming.deviceId}`,
        },
        ...prev,
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to simulate webhook"
      );
    } finally {
      setWebhookLoading(false);
    }
  }

  function handleSelectDispute(dispute: DisputeCase) {
    setSelectedDisputeId(dispute.id);
    setMemoryEnabled(dispute.recommendedMemory);
    setChaseQ4PolicyShift(dispute.recommendedPolicyShift);
    setCompareBaseline(null);
    setPipelineState({});
    setError(null);
  }

  async function handleRunDispute(compareMode = false) {
    if (!bankId) {
      setError("Hindsight bank not initialized yet. Click Reset Demo.");
      return;
    }

    setRunning(true);
    setIsReplayMode(false);
    setError(null);
    setPipelineState({});
    if (!compareMode) setCompareBaseline(null);

    const isPreset = DEMO_DISPUTES.some((d) => d.id === selectedDispute.id);

    try {
      if (compareMode) {
        const res = await fetch("/api/dispute/run", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            disputeId: selectedDispute.id,
            customDispute: isPreset ? undefined : selectedDispute,
            bankId,
            memoryEnabled,
            chaseQ4PolicyShift,
            compareMode: true,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data.error || "Dispute comparison failed");
        }
        const runResult: AgentRunResult = data.result;
        setResultsByDispute((prev) => ({
          ...prev,
          [selectedDispute.id]: runResult,
        }));
        if (data.baseline) {
          setCompareBaseline(data.baseline);
        }
        setTraces((prev) => [...runResult.traces.slice().reverse(), ...prev]);
        return;
      }

      // Real-time streaming execution via NDJSON (/api/dispute/stream)
      const res = await fetch("/api/dispute/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          disputeId: selectedDispute.id,
          customDispute: isPreset ? undefined : selectedDispute,
          bankId,
          memoryEnabled,
          chaseQ4PolicyShift,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Streaming dispute run failed");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";

        for (const line of lines) {
          if (!line.trim()) continue;
          const msg = JSON.parse(line);
          if (msg.type === "progress" && msg.event) {
            const ev = msg.event as AgentProgressEvent;
            setPipelineState((prev) => ({ ...prev, [ev.stage]: ev }));
          } else if (msg.type === "done" && msg.result) {
            const runResult: AgentRunResult = msg.result;
            setResultsByDispute((prev) => ({
              ...prev,
              [selectedDispute.id]: runResult,
            }));
            setTraces((prev) => [
              ...runResult.traces.slice().reverse(),
              ...prev,
            ]);
          } else if (msg.type === "error") {
            throw new Error(msg.error || "Agent execution failed");
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected agent error");
    } finally {
      setRunning(false);
    }
  }

  function handleExportJson() {
    if (!activeResult) return;
    const dossier = {
      exportedAt: new Date().toISOString(),
      dispute: selectedDispute,
      representmentPacket: {
        selectedEvidence: activeResult.selectedEvidence.map((k) => ({
          key: k,
          costUsd: EVIDENCE_COSTS[k],
        })),
        totalPullCostUsd: activeResult.adjudication.evidenceCostUsd,
        rebuttalSummary: activeResult.rebuttalSummary,
        fraudAlert: activeResult.fraudAlert,
        fraudAlertReason: activeResult.fraudAlertReason,
        citedMemories: activeResult.citedMemories,
      },
      adjudication: activeResult.adjudication,
      modelUsed: activeResult.modelUsed,
    };
    const blob = new Blob([JSON.stringify(dossier, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chargeguard-dossier-${selectedDispute.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCopyMarkdown() {
    if (!activeResult) return;
    const md = [
      `# Representment Dossier — ${selectedDispute.id.toUpperCase()}`,
      `- **Issuer:** ${selectedDispute.bank} (Reason ${selectedDispute.reasonCode})`,
      `- **Amount:** $${selectedDispute.amount.toLocaleString()}`,
      `- **Verdict:** ${activeResult.adjudication.verdict} (Pull Cost: $${activeResult.adjudication.evidenceCostUsd})`,
      `- **Selected Evidence:** ${activeResult.selectedEvidence.join(", ")}`,
      activeResult.fraudAlert
        ? `- **Fraud Ring Alert:** ${activeResult.fraudAlertReason}`
        : "",
      `\n## Rebuttal Strategy\n${activeResult.rebuttalSummary}`,
      `\n## Issuer Response\n${activeResult.adjudication.bankReason}`,
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMd(true);
      setTimeout(() => setCopiedMd(false), 2000);
    } catch {
      setError("Could not copy to clipboard in this browser context.");
    }
  }

  async function handleReflectPlaybook() {
    if (!bankId) return;
    setReflecting(true);
    setRightTab("playbook");
    setError(null);
    try {
      const res = await fetch("/api/playbook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Playbook synthesis failed");
      }
      setPlaybookText(data.playbook);
      if (data.trace) {
        setTraces((prev) => [data.trace, ...prev]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reflect failed");
    } finally {
      setReflecting(false);
    }
  }

  async function handleTeachLive() {
    if (!bankId || !customLetter.trim()) return;
    setTeaching(true);
    setError(null);
    try {
      const res = await fetch("/api/teach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bankId, rawBankLetter: customLetter }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Failed to retain rejection letter");
      }
      if (data.trace) {
        setTraces((prev) => [data.trace, ...prev]);
      }
      setRightTab("trace");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Live teach failed");
    } finally {
      setTeaching(false);
    }
  }

  return (
    <div className="app-shell">
      {/* TOP WAR ROOM BAR */}
      <header className="topbar">
        <div className="brand">
          <Link href="/" className="back-pill" title="Back to Overview">
            <ArrowLeft size={14} /> Overview
          </Link>
          <div className="brand-icon">
            <Shield size={20} />
          </div>
          <div>
            <h1 className="brand-title">ChargeGuard AI</h1>
            <div className="brand-sub">
              Every lost dispute makes the next one winnable • Hindsight Two-Bank
              Memory
            </div>
          </div>
        </div>

        <div className="metrics-row">
          <div className="kpi-card">
            <div className="kpi-label">Recovered</div>
            <div className="kpi-value green">
              +${totalRecovered.toLocaleString()}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Lost</div>
            <div className="kpi-value red">-${totalLost.toLocaleString()}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Pull Cost</div>
            <div className="kpi-value" style={{ color: "#fbbf24" }}>
              ${totalPullCost}
            </div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">Win Rate</div>
            <div className="kpi-value cyan">{winRate}%</div>
          </div>
        </div>

        <div className="controls-row">
          <button
            type="button"
            aria-pressed={memoryEnabled}
            onClick={() => setMemoryEnabled((v) => !v)}
            className={`toggle-btn ${memoryEnabled ? "active-indigo" : ""}`}
          >
            <Brain size={15} />
            Hindsight Memory: {memoryEnabled ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            aria-pressed={chaseQ4PolicyShift}
            onClick={() => setChaseQ4PolicyShift((v) => !v)}
            className={`toggle-btn ${chaseQ4PolicyShift ? "active-amber" : ""}`}
          >
            <AlertTriangle size={15} />
            Chase Q4 Policy Shift: {chaseQ4PolicyShift ? "ACTIVE" : "OFF"}
          </button>

          <button
            type="button"
            onClick={loadRecordedReplay}
            disabled={running}
            className="reset-btn"
            title="Load a recorded 5-dispute run (offline fallback, not live)"
          >
            <History size={14} />
            Replay recorded run
          </button>

          <button
            type="button"
            onClick={initDemoBank}
            disabled={seeding || running}
            className="reset-btn"
          >
            <RotateCcw size={14} />
            {seeding ? "Seeding..." : "Reset Demo"}
          </button>
        </div>
      </header>

      {/* DISMISSIBLE ONBOARDING GUIDE */}
      {showOnboarding && (
        <div className="onboarding-bar">
          <div className="onboarding-steps">
            <span className="onboarding-badge">QUICK START</span>
            <span>
              <strong>1.</strong> Run Dispute #1 (Memory OFF — loses) →{" "}
              <strong>2.</strong> Click Dispute #2 &amp;{" "}
              <strong>Compare OFF vs ON</strong> → <strong>3.</strong> Run
              #3–#5, fire a live <strong>Webhook</strong>, or open{" "}
              <strong>Playbook (Model)</strong>.
            </span>
          </div>
          <button
            type="button"
            onClick={handleDismissOnboarding}
            className="icon-dismiss-btn"
            aria-label="Dismiss quick start banner"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* MAIN 3-COLUMN WAR ROOM */}
      <main className="main-grid">
        {/* LEFT COLUMN: DISPUTE QUEUE + WEBHOOK + CUSTOM */}
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <FileCheck2 size={15} /> Queue ({allDisputes.length})
            </div>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                type="button"
                onClick={handleSimulateWebhook}
                disabled={webhookLoading || running}
                className="mini-btn"
                title="Fire a live POST /api/webhook/stripe charge.dispute.created event"
              >
                <Webhook size={12} /> {webhookLoading ? "..." : "Webhook"}
              </button>
              <button
                type="button"
                onClick={() => setShowCustomForm((v) => !v)}
                className="mini-btn"
                title="Add your own live dispute case"
              >
                <Plus size={13} /> {showCustomForm ? "Close" : "Custom"}
              </button>
            </div>
          </div>

          {showCustomForm && (
            <form onSubmit={handleAddCustomDispute} className="custom-form">
              <div className="custom-form-row">
                <select
                  aria-label="Issuing bank"
                  value={customBank}
                  onChange={(e) =>
                    setCustomBank(e.target.value as "Chase" | "Amex" | "Citi")
                  }
                >
                  <option value="Chase">Chase</option>
                  <option value="Amex">Amex</option>
                  <option value="Citi">Citi</option>
                </select>
                <select
                  aria-label="Reason code"
                  value={customReason}
                  onChange={(e) =>
                    setCustomReason(e.target.value as "10.4" | "C08")
                  }
                >
                  <option value="10.4">10.4 (Fraud)</option>
                  <option value="C08">C08 (Not Received)</option>
                </select>
                <input
                  aria-label="Dispute amount USD"
                  type="number"
                  min={1}
                  max={100000}
                  value={customAmount}
                  onChange={(e) => setCustomAmount(e.target.value)}
                  placeholder="Amount $"
                />
              </div>
              <input
                aria-label="Customer name"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Customer Name"
              />
              <input
                aria-label="Customer email"
                value={customEmail}
                onChange={(e) => setCustomEmail(e.target.value)}
                placeholder="Customer Email"
              />
              <input
                aria-label="Shipping address"
                value={customAddress}
                onChange={(e) => setCustomAddress(e.target.value)}
                placeholder="Shipping Address"
              />
              <input
                aria-label="Device fingerprint"
                value={customDevice}
                onChange={(e) => setCustomDevice(e.target.value)}
                placeholder="Device ID (e.g. dev_991a_ios)"
              />
              <input
                aria-label="Cardholder claim"
                value={customClaim}
                onChange={(e) => setCustomClaim(e.target.value)}
                placeholder="Cardholder claim..."
              />
              <button
                type="submit"
                className="primary-btn"
                style={{
                  justifyContent: "center",
                  padding: "8px 12px",
                  fontSize: 12,
                }}
              >
                Add &amp; Select Custom Dispute
              </button>
            </form>
          )}

          <div className="queue-list">
            {allDisputes.map((dispute) => {
              const res = resultsByDispute[dispute.id];
              const isSelected = dispute.id === selectedDispute.id;
              return (
                <button
                  key={dispute.id}
                  type="button"
                  onClick={() => handleSelectDispute(dispute)}
                  className={`queue-card ${isSelected ? "selected" : ""}`}
                >
                  <div className="queue-card-top">
                    <span className="step-badge">
                      Dispute #{dispute.stepNumber}
                    </span>
                    {res ? (
                      <span
                        className={`verdict-pill ${
                          res.adjudication.verdict === "WON" ? "won" : "lost"
                        }`}
                      >
                        {res.adjudication.verdict}
                      </span>
                    ) : (
                      <span className="step-badge">{dispute.bank}</span>
                    )}
                  </div>
                  <div className="queue-title">{dispute.title}</div>
                  <div className="queue-sub">{dispute.subtitle}</div>
                  <div className="queue-meta">
                    <span className="mono">
                      {dispute.bank} • Code {dispute.reasonCode}
                    </span>
                    <strong>${dispute.amount.toLocaleString()}</strong>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* CENTER COLUMN: CASE DETAILS, LIVE STREAMING PIPELINE & VERDICT */}
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <Sparkles size={15} /> Dispute #{selectedDispute.stepNumber}:{" "}
              {selectedDispute.id.toUpperCase()}
            </div>
            <span className="mono hint-text">
              Packet Cap: 4 • Banks:{" "}
              {isReplayMode
                ? "Recorded Replay"
                : bankId
                  ? `${bankId}-issuer / -merchant`
                  : error
                    ? "not connected"
                    : "seeding..."}
            </span>
          </div>

          {isReplayMode && (
            <div className="replay-banner">
              <History size={15} style={{ flexShrink: 0 }} />
              <span>
                <strong>RECORDED REPLAY (Not Live):</strong> Viewing a recorded
                5-dispute run from <code>/replay.json</code>. Click{" "}
                <strong>Reset Demo</strong> to run live against Hindsight + Groq.
              </span>
            </div>
          )}

          {error && <div className="error-box">{error}</div>}

          <div className="case-grid">
            <div className="meta-box">
              <div className="meta-label">Amount &amp; Issuer</div>
              <div className="meta-val">
                ${selectedDispute.amount.toLocaleString()} •{" "}
                {selectedDispute.bank} ({selectedDispute.reasonCode})
              </div>
            </div>
            <div className="meta-box">
              <div className="meta-label">Customer</div>
              <div className="meta-val">{selectedDispute.customerName}</div>
              <div className="hint-text mono">
                {selectedDispute.customerEmail}
              </div>
            </div>
            <div className="meta-box">
              <div className="meta-label">Device &amp; Shipping</div>
              <div className="meta-val mono">{selectedDispute.deviceId}</div>
              <div className="hint-text">{selectedDispute.shippingAddress}</div>
            </div>
          </div>

          <div className="claim-box">
            <strong>Cardholder Claim ({selectedDispute.reasonLabel}):</strong>{" "}
            {selectedDispute.claimStatement}
          </div>

          <div className="run-bar">
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={() => handleRunDispute(false)}
                disabled={running || seeding || !bankId}
                className="primary-btn"
              >
                {running ? (
                  <>
                    <Loader2 size={16} className="spin" /> Streaming Live...
                  </>
                ) : (
                  <>
                    <Play size={15} /> Run ChargeGuard Agent
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => handleRunDispute(true)}
                disabled={running || seeding || !bankId}
                className="secondary-btn"
                title="Run Memory OFF vs Memory ON side-by-side on this exact dispute"
              >
                <Columns2 size={15} /> Compare OFF vs ON
              </button>
            </div>

            <span className="hint-text">
              Mode:{" "}
              <strong>
                {memoryEnabled ? "Hindsight ON" : "Stateless OFF"}
              </strong>{" "}
              • Policy:{" "}
              <strong>
                {chaseQ4PolicyShift ? "Chase Q4 Updated" : "Standard"}
              </strong>
            </span>
          </div>

          {/* LIVE 4-STAGE STREAMING PIPELINE */}
          {Object.keys(pipelineState).length > 0 && (
            <div className="pipeline-bar">
              {PIPELINE_STAGES.map((stage) => {
                const ev = pipelineState[stage.key];
                const stateClass = !ev
                  ? "pending"
                  : ev.status === "running"
                    ? "running"
                    : "done";
                return (
                  <div key={stage.key} className={`pipeline-step ${stateClass}`}>
                    <div className="pipeline-step-top">
                      <span>{stage.label}</span>
                      {ev?.status === "running" && (
                        <Loader2 size={12} className="spin" />
                      )}
                      {ev?.status === "done" && (
                        <span className="mono" style={{ fontSize: 10, color: "#6ee7b7" }}>
                          {ev.latencyMs !== undefined ? `${ev.latencyMs}ms` : "✓"}
                        </span>
                      )}
                    </div>
                    <div className="pipeline-step-msg">
                      {ev ? ev.message : "Waiting..."}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* OPTIONAL SIDE-BY-SIDE COMPARE VIEW */}
          {compareBaseline && activeResult && (
            <div>
              <div className="section-subtitle">
                Live Split-Screen Comparison (Same Dispute, Same Moment)
              </div>
              <div className="compare-grid">
                <div
                  className={`compare-card ${
                    compareBaseline.adjudication.verdict === "WON"
                      ? "won"
                      : "lost"
                  }`}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontWeight: 700,
                      fontSize: 13,
                    }}
                  >
                    <span>Stateless LLM (Memory OFF)</span>
                    <span
                      className={`verdict-pill ${
                        compareBaseline.adjudication.verdict === "WON"
                          ? "won"
                          : "lost"
                      }`}
                    >
                      {compareBaseline.adjudication.verdict} (
                      {compareBaseline.adjudication.amountDelta >= 0 ? "+" : "-"}
                      $
                      {Math.abs(
                        compareBaseline.adjudication.amountDelta
                      ).toLocaleString()}
                      )
                    </span>
                  </div>
                  <div className="evidence-pills">
                    {compareBaseline.selectedEvidence.map((k) => (
                      <span key={k} className="evidence-pill mono">
                        {k} (${EVIDENCE_COSTS[k]})
                      </span>
                    ))}
                  </div>
                  <div className="hint-text">
                    {compareBaseline.adjudication.bankReason}
                  </div>
                </div>

                <div
                  className={`compare-card ${
                    activeResult.adjudication.verdict === "WON" ? "won" : "lost"
                  }`}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontWeight: 700,
                      fontSize: 13,
                    }}
                  >
                    <span>ChargeGuard (Hindsight ON)</span>
                    <span
                      className={`verdict-pill ${
                        activeResult.adjudication.verdict === "WON"
                          ? "won"
                          : "lost"
                      }`}
                    >
                      {activeResult.adjudication.verdict} (
                      {activeResult.adjudication.amountDelta >= 0 ? "+" : "-"}$
                      {Math.abs(
                        activeResult.adjudication.amountDelta
                      ).toLocaleString()}
                      )
                    </span>
                  </div>
                  <div className="evidence-pills">
                    {activeResult.selectedEvidence.map((k) => (
                      <span key={k} className="evidence-pill mono">
                        {k} (${EVIDENCE_COSTS[k]})
                      </span>
                    ))}
                  </div>
                  <div className="hint-text">
                    {activeResult.adjudication.bankReason}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeResult ? (
            <>
              {/* VERDICT BANNER */}
              <div
                className={`verdict-banner ${
                  activeResult.adjudication.verdict === "WON" ? "won" : "lost"
                }`}
              >
                <div className="verdict-banner-top">
                  <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {activeResult.adjudication.verdict === "WON" ? (
                      <CheckCircle2 size={20} color="#10b981" />
                    ) : (
                      <XCircle size={20} color="#ef4444" />
                    )}
                    BANK VERDICT: {activeResult.adjudication.verdict} (
                    {activeResult.adjudication.amountDelta >= 0 ? "+" : "-"}$
                    {Math.abs(
                      activeResult.adjudication.amountDelta
                    ).toLocaleString()}
                    )
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="mono" style={{ fontSize: 12 }}>
                      Pull Cost: ${activeResult.adjudication.evidenceCostUsd} •{" "}
                      {activeResult.modelUsed}
                    </span>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="mini-btn"
                      title="Download full representment dossier as JSON"
                    >
                      <Download size={12} /> JSON
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyMarkdown}
                      className="mini-btn"
                      title="Copy rebuttal summary as Markdown"
                    >
                      {copiedMd ? <Check size={12} /> : <Copy size={12} />}{" "}
                      {copiedMd ? "Copied" : "Copy MD"}
                    </button>
                  </div>
                </div>
                <div style={{ fontSize: 13, lineHeight: 1.45 }}>
                  {activeResult.adjudication.bankReason}
                </div>
              </div>

              {/* FRAUD ALERT BANNER */}
              {activeResult.fraudAlert && (
                <div className="fraud-banner">
                  <AlertTriangle size={18} style={{ flexShrink: 0 }} />
                  <div>
                    <strong>REPEAT FRIENDLY-FRAUD RING DETECTED:</strong>{" "}
                    {activeResult.fraudAlertReason ||
                      "Matched shipping address and device fingerprint to a confirmed historical friendly-fraud dispute."}
                  </div>
                </div>
              )}

              {/* EVIDENCE PACKET */}
              <div>
                <div className="section-subtitle">
                  Assembled Evidence Packet (
                  {activeResult.selectedEvidence.length}/4 Artifacts • Pull Cost:
                  ${activeResult.adjudication.evidenceCostUsd})
                </div>
                <div className="evidence-pills">
                  {activeResult.selectedEvidence.map((key) => (
                    <span key={key} className="evidence-pill mono">
                      {key} (${EVIDENCE_COSTS[key]})
                    </span>
                  ))}
                </div>
                <p
                  style={{
                    marginTop: 10,
                    fontSize: 13,
                    color: "#cbd5e1",
                    lineHeight: 1.5,
                  }}
                >
                  {activeResult.rebuttalSummary}
                </p>
              </div>

              {/* TRANSPARENT BANK RULE CHECKLIST */}
              <div>
                <div className="section-subtitle">
                  Issuer Adjudication Checklist (
                  {activeResult.adjudication.policyVersion})
                </div>
                <div className="checklist">
                  {activeResult.adjudication.checkedRules.map((rule) => (
                    <div key={rule.evidenceKey} className="check-row">
                      <span>
                        {rule.ruleLabel}{" "}
                        <span className="mono hint-text">
                          ({rule.evidenceKey})
                        </span>
                      </span>
                      <span
                        className={rule.passed ? "check-pass" : "check-fail"}
                      >
                        {rule.passed ? "✓ SUBMITTED" : "✗ MISSING"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* CITED HINDSIGHT MEMORIES */}
              <div>
                <div className="section-subtitle">
                  Cited Hindsight Memories ({activeResult.citedMemories.length})
                </div>
                {activeResult.citedMemories.length > 0 ? (
                  <div className="cited-list">
                    {activeResult.citedMemories.map((mem, idx) => (
                      <div
                        key={idx}
                        className={`cited-card ${
                          mem.status === "SUPERSEDED"
                            ? "superseded"
                            : mem.status === "FRAUD_ALERT"
                              ? "fraud"
                              : ""
                        }`}
                      >
                        <span className={`status-tag ${mem.status}`}>
                          {mem.status === "SUPERSEDED"
                            ? "SUPERSEDED RULE"
                            : mem.status === "FRAUD_ALERT"
                              ? "FRAUD ENTITY MATCH"
                              : "ACTIVE RULE"}
                        </span>
                        <div className="cited-text">{mem.text}</div>
                        <div className="hint-text">{mem.reason}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="hint-text">
                    No Hindsight memories cited (stateless baseline or cold
                    bank).
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="empty-state">
              Click <strong>Run ChargeGuard Agent</strong> to watch the 4-stage
              Hindsight + Groq pipeline stream live, or click{" "}
              <strong>Compare OFF vs ON</strong> for an instant side-by-side
              memory comparison.
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: LIVE TRACE | MENTAL MODEL PLAYBOOK | LIVE TEACH */}
        <section className="panel trace-col">
          <div className="panel-header">
            <div className="panel-title">
              <Activity size={15} /> Hindsight Engine
            </div>
            <span className="step-badge">{traces.length} ops</span>
          </div>

          <div className="tab-row">
            <button
              type="button"
              onClick={() => setRightTab("trace")}
              className={`tab-btn ${rightTab === "trace" ? "active" : ""}`}
            >
              Trace
            </button>
            <button
              type="button"
              onClick={handleReflectPlaybook}
              className={`tab-btn ${rightTab === "playbook" ? "active" : ""}`}
            >
              Playbook (Model)
            </button>
            <button
              type="button"
              onClick={() => setRightTab("teach")}
              className={`tab-btn ${rightTab === "teach" ? "active" : ""}`}
            >
              Teach Live
            </button>
          </div>

          {rightTab === "trace" && (
            <div className="trace-list">
              {traces.length === 0 ? (
                <div className="empty-state">
                  Initializing Hindsight two-bank memory...
                </div>
              ) : (
                traces.map((t) => (
                  <div key={t.id} className="trace-item">
                    <div className="trace-top">
                      <span className={`op-badge ${t.operation}`}>
                        {t.operation}
                      </span>
                      <span className="mono hint-text">
                        {t.latencyMs ? `${t.latencyMs}ms` : ""}
                      </span>
                    </div>
                    <div style={{ fontWeight: 600, color: "#e2e8f0" }}>
                      {t.queryOrSummary}
                    </div>
                    {t.details && (
                      <div className="trace-details mono">{t.details}</div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {rightTab === "playbook" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <button
                type="button"
                onClick={handleReflectPlaybook}
                disabled={reflecting || !bankId}
                className="secondary-btn"
              >
                {reflecting ? (
                  <>
                    <Loader2 size={14} className="spin" /> Refreshing Hindsight
                    Mental Model...
                  </>
                ) : (
                  <>
                    <BookOpen size={14} /> Refresh Issuer Playbook
                  </>
                )}
              </button>
              <div className="playbook-box playbook-md">
                {playbookText ? (
                  <ReactMarkdown>{playbookText}</ReactMarkdown>
                ) : (
                  "Click 'Refresh Issuer Playbook' after running disputes to refresh the persistent Hindsight Mental Model."
                )}
              </div>
            </div>
          )}

          {rightTab === "teach" && (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="hint-text">
                Paste any raw bank denial letter below. Hindsight retains it
                live into the shared issuer bank and queues a Mental Model
                refresh.
              </div>
              <textarea
                aria-label="Raw bank rejection letter"
                maxLength={2000}
                className="teach-textarea mono"
                value={customLetter}
                onChange={(e) => setCustomLetter(e.target.value)}
              />
              <button
                type="button"
                onClick={handleTeachLive}
                disabled={teaching || !bankId}
                className="primary-btn"
                style={{ justifyContent: "center" }}
              >
                {teaching ? (
                  <>
                    <Loader2 size={15} className="spin" /> Retaining to
                    Hindsight...
                  </>
                ) : (
                  <>
                    <Send size={14} /> Retain Raw Rejection Live
                  </>
                )}
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
