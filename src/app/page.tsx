import Link from "next/link";
import {
  Shield,
  ArrowRight,
  Brain,
  Fingerprint,
  RefreshCw,
  Database,
  Lock,
  Activity,
  History,
  Zap,
} from "lucide-react";

export default function WelcomePage() {
  return (
    <div className="landing-shell">
      <nav className="landing-nav">
        <div className="brand">
          <div className="brand-icon">
            <Shield size={20} />
          </div>
          <div>
            <div className="brand-title">ChargeGuard AI</div>
            <div className="brand-sub">Issuer-Adaptive Chargeback Defense</div>
          </div>
        </div>

        <div className="landing-nav-links">
          <a href="#how-it-works" className="nav-link">
            How It Works
          </a>
          <a href="#architecture" className="nav-link">
            Two-Bank Architecture
          </a>
          <Link href="/war-room" className="primary-btn" style={{ padding: "9px 16px", fontSize: 13 }}>
            Launch Live War Room <ArrowRight size={14} />
          </Link>
        </div>
      </nav>

      <main className="landing-main">
        {/* HERO */}
        <section className="hero-section">
          <div className="hero-pill">
            <Zap size={13} /> Live Hindsight Cloud Two-Bank Memory + Groq Streaming Pipeline
          </div>
          <h1 className="hero-title">
            Every lost dispute makes your next one winnable.
          </h1>
          <p className="hero-subtitle">
            Merchants lose chargeback representments because every card issuer
            (Chase, Amex, Citi) enforces shifting, unwritten evidence rules—and
            pulling paid compliance artifacts costs real money. ChargeGuard AI
            gives your dispute agent persistent memory that learns from every
            denial, catches repeat friendly-fraud rings, and adapts live when
            bank policies drift.
          </p>

          <div className="hero-ctas">
            <Link href="/war-room" className="primary-btn" style={{ padding: "13px 24px", fontSize: 15 }}>
              Launch Live War Room <ArrowRight size={16} />
            </Link>
            <Link href="/war-room?replay=1" className="secondary-btn" style={{ padding: "13px 20px", fontSize: 14 }}>
              <History size={15} /> Open Recorded Replay
            </Link>
          </div>

          <div className="hero-stats">
            <div className="hero-stat-card">
              <div className="hero-stat-val green">-$1,450 → +$2,100</div>
              <div className="hero-stat-label">
                Before/after recovery swing on Chase Visa 10.4
              </div>
            </div>
            <div className="hero-stat-card">
              <div className="hero-stat-val cyan">2 Isolated Banks</div>
              <div className="hero-stat-label">
                Private merchant PII bank + anonymized issuer playbook bank
              </div>
            </div>
            <div className="hero-stat-card">
              <div className="hero-stat-val indigo">Live Streaming</div>
              <div className="hero-stat-label">
                Real-time 4-stage pipeline, webhook simulator &amp; packet export
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section id="how-it-works" className="landing-section">
          <div className="section-eyebrow">HOW REAL-TIME MEMORY WORKS</div>
          <h2 className="section-heading">
            Three Hindsight primitives working together in one closed loop
          </h2>
          <div className="feature-grid">
            <div className="feature-card">
              <div className="feature-icon indigo">
                <Brain size={20} />
              </div>
              <h3>1. Negative Memory (retain + tag-scoped recall)</h3>
              <p>
                Without memory, a cost-conscious agent submits $0 invoices and
                loses Chase 10.4 disputes. After retaining the raw denial
                notice, tag-scoped recall surfaces only Chase 10.4 rules so the
                next dispute pays $35 for AVS + IP logs and recovers $2,100.
              </p>
            </div>
            <div className="feature-card">
              <div className="feature-icon red">
                <Fingerprint size={20} />
              </div>
              <h3>2. Cross-Dispute Fraud Ring Graph</h3>
              <p>
                A repeat friendly-fraudster rotates emails across weeks on Amex
                C08. Our private merchant bank uses{" "}
                <code>retainExtractionMode: &quot;verbatim&quot;</code> to preserve exact
                shipping units and device IDs, flagging the repeat ring live.
              </p>
            </div>
            <div className="feature-card">
              <div className="feature-icon amber">
                <RefreshCw size={20} />
              </div>
              <h3>3. Policy Drift &amp; Persistent Mental Model</h3>
              <p>
                When Chase silently tightens Q4 rules for orders over $1,000,
                ChargeGuard loses once, retains the timestamped denial, marks
                the old rule <code>SUPERSEDED</code> on the next dispute, and
                updates a persistent Hindsight <strong>Mental Model</strong>.
              </p>
            </div>
          </div>
        </section>

        {/* TWO-BANK ARCHITECTURE */}
        <section id="architecture" className="landing-section">
          <div className="section-eyebrow">PRODUCTION-INSPIRED PRIVACY</div>
          <h2 className="section-heading">
            Two-Bank Hindsight Isolation (Live in Every Session)
          </h2>
          <div className="arch-grid">
            <div className="arch-card">
              <div className="arch-card-top">
                <Lock size={18} color="#f59e0b" />
                <span>Private Merchant Bank (&lt;session&gt;-merchant)</span>
              </div>
              <p>
                Stores customer-specific forensic records: shipping addresses,
                apartment units, device fingerprints, burner emails, and
                confirmed friendly-fraud links. Configured with{" "}
                <code>retainExtractionMode: &quot;verbatim&quot;</code> so forensic IDs
                are never summarized away.
              </p>
            </div>
            <div className="arch-card">
              <div className="arch-card-top">
                <Database size={18} color="#6366f1" />
                <span>Shared Issuer Bank (&lt;session&gt;-issuer)</span>
              </div>
              <p>
                Stores zero-PII anonymized card-issuer adjudication notices
                tagged by <code>[bank, reasonCode]</code> and maintains the
                persistent <code>issuer-playbook</code>{" "}
                <strong>Hindsight Mental Model</strong> with{" "}
                <code>refreshAfterConsolidation: true</code>.
              </p>
            </div>
          </div>
        </section>

        {/* CTA FOOTER */}
        <section className="landing-cta-box">
          <div>
            <h3>Ready to test it live?</h3>
            <p>
              Run the 5-dispute learning arc, fire a simulated Stripe webhook,
              add your own custom dispute, or paste any raw bank rejection
              letter in <strong>Teach Live</strong>.
            </p>
          </div>
          <Link href="/war-room" className="primary-btn" style={{ padding: "12px 22px" }}>
            <Activity size={16} /> Enter Dispute War Room
          </Link>
        </section>

        <footer className="landing-footer">
          <span>
            ChargeGuard AI • Built with Hindsight Cloud, Groq &amp; Next.js
          </span>
          <span>
            Note: Card-issuer adjudication is deterministically simulated so
            30–75 day representment loops can be verified live in seconds.
          </span>
        </footer>
      </main>
    </div>
  );
}
