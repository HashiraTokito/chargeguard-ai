"use client";

import { useEffect, useState, useCallback } from "react";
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
} from "lucide-react";
import { DEMO_DISPUTES, DisputeCase } from "@/data/disputes";
import type { AgentRunResult, MemoryTraceEvent } from "@/lib/agent";

export default function DisputeWarRoom() {
  const [bankId, setBankId] = useState<string>("");
  const [seeding, setSeeding] = useState<boolean>(false);
  const [selectedDisputeId, setSelectedDisputeId] = useState<string>(
    DEMO_DISPUTES[0].id
  );
  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(false);
  const [chaseQ4PolicyShift, setChaseQ4PolicyShift] = useState<boolean>(false);
  const [running, setRunning] = useState<boolean>(false);
  const [indexingCooldown, setIndexingCooldown] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [resultsByDispute, setResultsByDispute] = useState<
    Record<string, AgentRunResult>
  >({});
  const [traces, setTraces] = useState<MemoryTraceEvent[]>([]);

  const selectedDispute: DisputeCase =
    DEMO_DISPUTES.find((d) => d.id === selectedDisputeId) || DEMO_DISPUTES[0];
  const activeResult = resultsByDispute[selectedDispute.id];

  // Aggregate financial KPIs across all executed disputes
  const executedResults = Object.values(resultsByDispute);
  const totalRecovered = executedResults
    .filter((r) => r.adjudication.verdict === "WON")
    .reduce((sum, r) => sum + r.adjudication.amountDelta, 0);
  const totalLost = executedResults
    .filter((r) => r.adjudication.verdict === "LOST")
    .reduce((sum, r) => sum + Math.abs(r.adjudication.amountDelta), 0);
  const winRate =
    executedResults.length > 0
      ? Math.round(
          (executedResults.filter((r) => r.adjudication.verdict === "WON")
            .length /
            executedResults.length) *
            100
        )
      : 0;

  const initDemoBank = useCallback(async () => {
    setSeeding(true);
    setError(null);
    setResultsByDispute({});
    setTraces([]);
    setSelectedDisputeId(DEMO_DISPUTES[0].id);
    setMemoryEnabled(DEMO_DISPUTES[0].recommendedMemory);
    setChaseQ4PolicyShift(DEMO_DISPUTES[0].recommendedPolicyShift);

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

  useEffect(() => {
    initDemoBank();
  }, [initDemoBank]);

  function handleSelectDispute(dispute: DisputeCase) {
    setSelectedDisputeId(dispute.id);
    setMemoryEnabled(dispute.recommendedMemory);
    setChaseQ4PolicyShift(dispute.recommendedPolicyShift);
    setError(null);
  }

  async function handleRunDispute() {
    if (!bankId) {
      setError("Hindsight bank not initialized yet. Click Reset Demo.");
      return;
    }

    setRunning(true);
    setError(null);
    try {
      const res = await fetch("/api/dispute/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          disputeId: selectedDispute.id,
          bankId,
          memoryEnabled,
          chaseQ4PolicyShift,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Dispute run failed");
      }

      const runResult: AgentRunResult = data.result;
      setResultsByDispute((prev) => ({
        ...prev,
        [selectedDispute.id]: runResult,
      }));
      setTraces((prev) => [...runResult.traces.reverse(), ...prev]);

      // Brief 1.5s visual confirmation while Hindsight commits graph indexes
      setIndexingCooldown(true);
      setTimeout(() => setIndexingCooldown(false), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unexpected agent error");
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="app-shell">
      {/* TOP WAR ROOM BAR */}
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">
            <Shield size={20} />
          </div>
          <div>
            <div className="brand-title">ChargeGuard AI</div>
            <div className="brand-sub">
              Issuer-Adaptive Chargeback Defense • Hindsight Memory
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
            <div className="kpi-label">Win Rate</div>
            <div className="kpi-value cyan">{winRate}%</div>
          </div>
        </div>

        <div className="controls-row">
          <button
            type="button"
            onClick={() => setMemoryEnabled((v) => !v)}
            className={`toggle-btn ${memoryEnabled ? "active-indigo" : ""}`}
          >
            <Brain size={15} />
            Hindsight Memory: {memoryEnabled ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setChaseQ4PolicyShift((v) => !v)}
            className={`toggle-btn ${chaseQ4PolicyShift ? "active-amber" : ""}`}
          >
            <AlertTriangle size={15} />
            Chase Q4 Policy Shift: {chaseQ4PolicyShift ? "ACTIVE" : "OFF"}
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

      {/* MAIN 3-COLUMN WAR ROOM */}
      <main className="main-grid">
        {/* LEFT COLUMN: 5-DISPUTE DEMO QUEUE */}
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <FileCheck2 size={15} /> Dispute Queue (5-Step Arc)
            </div>
          </div>

          <div className="queue-list">
            {DEMO_DISPUTES.map((dispute) => {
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

        {/* CENTER COLUMN: CASE DETAILS, PACKET & BANK VERDICT */}
        <section className="panel">
          <div className="panel-header">
            <div className="panel-title">
              <Sparkles size={15} /> Dispute #{selectedDispute.stepNumber}:{" "}
              {selectedDispute.id.toUpperCase()}
            </div>
            <span className="mono hint-text">
              Bank ID: {bankId || "initializing..."}
            </span>
          </div>

          {error && <div className="error-box">{error}</div>}

          <div className="case-grid">
            <div className="meta-box">
              <div className="meta-label">Amount & Issuer</div>
              <div className="meta-val">
                ${selectedDispute.amount.toLocaleString()} •{" "}
                {selectedDispute.bank} ({selectedDispute.reasonCode})
              </div>
            </div>
            <div className="meta-box">
              <div className="meta-label">Customer</div>
              <div className="meta-val">{selectedDispute.customerName}</div>
              <div className="hint-text mono">{selectedDispute.customerEmail}</div>
            </div>
            <div className="meta-box">
              <div className="meta-label">Device & Shipping</div>
              <div className="meta-val mono">{selectedDispute.deviceId}</div>
              <div className="hint-text">{selectedDispute.shippingAddress}</div>
            </div>
          </div>

          <div className="claim-box">
            <strong>Cardholder Claim ({selectedDispute.reasonLabel}):</strong>{" "}
            {selectedDispute.claimStatement}
          </div>

          <div className="run-bar">
            <button
              type="button"
              onClick={handleRunDispute}
              disabled={running || seeding || indexingCooldown || !bankId}
              className="primary-btn"
            >
              {running ? (
                <>
                  <Loader2 size={16} className="spin" /> Running Hindsight +
                  Groq Agent...
                </>
              ) : indexingCooldown ? (
                <>
                  <Loader2 size={16} /> Indexing Outcome in Hindsight...
                </>
              ) : (
                <>
                  <Play size={15} /> Run ChargeGuard Agent
                </>
              )}
            </button>

            <span className="hint-text">
              Mode:{" "}
              <strong>
                {memoryEnabled ? "Hindsight Memory ON" : "Stateless (Memory OFF)"}
              </strong>{" "}
              • Policy:{" "}
              <strong>
                {chaseQ4PolicyShift ? "Chase Q4 Updated" : "Standard"}
              </strong>
            </span>
          </div>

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
                  <span className="mono" style={{ fontSize: 12 }}>
                    Model: {activeResult.modelUsed}
                  </span>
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
                  Assembled Evidence Packet ({activeResult.selectedEvidence.length}{" "}
                  Artifacts)
                </div>
                <div className="evidence-pills">
                  {activeResult.selectedEvidence.map((key) => (
                    <span key={key} className="evidence-pill mono">
                      {key}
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
                    No Hindsight memories cited (stateless baseline or cold bank).
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="empty-state">
              Click <strong>Run ChargeGuard Agent</strong> to execute Dispute #
              {selectedDispute.stepNumber}. Watch Hindsight recall, assemble the
              evidence packet, get adjudicated by {selectedDispute.bank}, and
              retain the lesson live.
            </div>
          )}
        </section>

        {/* RIGHT COLUMN: LIVE HINDSIGHT MEMORY TRACE */}
        <section className="panel trace-col">
          <div className="panel-header">
            <div className="panel-title">
              <Activity size={15} /> Live Hindsight Trace
            </div>
            <span className="step-badge">{traces.length} events</span>
          </div>

          <div className="trace-list">
            {traces.length === 0 ? (
              <div className="empty-state">
                Initializing Hindsight memory bank...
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
        </section>
      </main>
    </div>
  );
}
