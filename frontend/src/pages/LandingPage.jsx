import React from 'react';
import { Link } from 'react-router-dom';

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* ── Navbar ── */}
      <nav className="bg-white border-b border-gray-100 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">🛡️</span>
            <span className="text-lg font-bold text-gray-900 tracking-tight">PolicyGuard AP</span>
          </div>
          <div className="hidden md:flex items-center gap-6 text-sm font-medium text-gray-600">
            <a href="#how-it-works" className="hover:text-brand-700 transition-colors">How It Works</a>
            <a href="#features" className="hover:text-brand-700 transition-colors">Features</a>
            <Link to="/pricing" className="hover:text-brand-700 transition-colors">Pricing</Link>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/app/dashboard"
              className="text-sm font-medium text-gray-600 hover:text-brand-700 transition-colors hidden sm:block"
            >
              Sign In
            </Link>
            <Link
              to="/app/dashboard"
              className="px-4 py-2 bg-brand-600 text-white text-sm font-semibold rounded-lg hover:bg-brand-700 transition-colors shadow-sm"
            >
              Try Free →
            </Link>
          </div>
        </div>
      </nav>

      {/* ── Hero Section ── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-50 via-white to-blue-50"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 pb-20 sm:pt-24 sm:pb-28">
          <div className="text-center max-w-4xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-100 text-brand-800 text-xs font-semibold rounded-full mb-6 border border-brand-200">
              <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span>
              100% Deterministic — Zero AI Hallucination Math
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-gray-900 tracking-tight leading-tight">
              Stop Paying
              <span className="text-brand-600"> Wrong Invoices.</span>
            </h1>
            <p className="mt-5 text-lg sm:text-xl text-gray-600 max-w-2xl mx-auto leading-relaxed">
              AI-powered Three-Way Match clears 80% of invoices autonomously in under 1.2 seconds. 
              Catches closed-PO fraud. Routes exceptions to the right approver on Slack.
            </p>
            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Link
                to="/app/dashboard"
                className="w-full sm:w-auto px-8 py-3.5 bg-brand-600 text-white text-base font-bold rounded-xl hover:bg-brand-700 transition-all shadow-lg shadow-brand-600/25 flex items-center justify-center gap-2"
              >
                <span>⚡</span> Try Interactive Demo
              </Link>
              <a
                href="#how-it-works"
                className="w-full sm:w-auto px-8 py-3.5 bg-white text-gray-700 text-base font-semibold rounded-xl border border-gray-200 hover:border-brand-300 hover:bg-brand-50 transition-all flex items-center justify-center gap-2"
              >
                See How It Works ↓
              </a>
            </div>
          </div>

          {/* Stats Row */}
          <div className="mt-16 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto">
            {[
              { value: '< 1.2s',  label: 'Per Invoice Match' },
              { value: '80%',     label: 'Auto-Pass Rate' },
              { value: '15+',     label: 'Policy Clauses' },
              { value: '$0',      label: 'To Get Started' },
            ].map(stat => (
              <div key={stat.label} className="text-center p-4 bg-white rounded-xl border border-gray-100 shadow-sm">
                <div className="text-2xl font-extrabold text-brand-700">{stat.value}</div>
                <div className="text-xs text-gray-500 mt-1 font-medium">{stat.label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pain → Solution ── */}
      <section className="py-16 sm:py-20 bg-gray-50 border-y border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900">Three Problems. One Engine.</h2>
            <p className="mt-3 text-gray-600 max-w-xl mx-auto">
              Every enterprise AP team battles the same bottlenecks. PolicyGuard AP eliminates all three.
            </p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              {
                pain: '⏰ 15 min per invoice',
                painDesc: 'Manual SAP screen toggling, recalculating price units, checking GRN quantities.',
                solution: '✅ Under 1.2 seconds',
                solutionDesc: 'Autonomous straight-through processing. Zero human touch for clean invoices.',
                color: 'emerald',
              },
              {
                pain: '🔓 Closed PO fraud slips through',
                painDesc: 'Rushed accountants process invoices against cancelled or deleted purchase orders.',
                solution: '🛡️ HOLD-1 auto payment block',
                solutionDesc: 'CL-1 clause instantly halts billing against closed/deleted PO lines.',
                color: 'rose',
              },
              {
                pain: '📱 Phone calls for approvals',
                painDesc: 'Procurement heads get interrupted by calls asking them to "approve invoice #4532."',
                solution: '📲 1-click Slack approval',
                solutionDesc: 'Interactive Block Kit cards with full variance evidence. Approve from your phone in 5 seconds.',
                color: 'amber',
              },
            ].map(card => (
              <div key={card.pain} className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-6 border-b border-gray-100 bg-gray-50">
                  <div className="text-sm font-bold text-gray-900">{card.pain}</div>
                  <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">{card.painDesc}</p>
                </div>
                <div className="p-6">
                  <div className="text-sm font-bold text-brand-700">{card.solution}</div>
                  <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">{card.solutionDesc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ── */}
      <section id="how-it-works" className="py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900">How It Works</h2>
            <p className="mt-3 text-gray-600 max-w-xl mx-auto">
              Four steps from raw invoice to audit-locked clearance.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: '1',
                icon: '📥',
                title: 'Ingest Invoices',
                desc: 'Upload CSVs, connect your ERP API, or drop a scanned PDF. Gemini AI reads any vendor document.',
              },
              {
                step: '2',
                icon: '🔬',
                title: 'Deterministic Match',
                desc: 'The policy engine verifies PO rates, GRN quantities, UoM conversions, and 15+ tolerance clauses. Zero AI math.',
              },
              {
                step: '3',
                icon: '🚦',
                title: 'Auto-Route Outcome',
                desc: 'Pass → auto-clear for payment. Escalate → Slack card to authorized approver. Stop → HOLD-1 payment block.',
              },
              {
                step: '4',
                icon: '🔒',
                title: 'Audit Trail Locked',
                desc: 'Every decision, timestamp, approver, and variance is recorded in an immutable, SOX-ready audit log.',
              },
            ].map(item => (
              <div key={item.step} className="relative p-6 bg-white rounded-2xl border border-gray-200 shadow-sm">
                <div className="w-8 h-8 bg-brand-100 text-brand-700 rounded-lg flex items-center justify-center text-sm font-extrabold mb-4">
                  {item.step}
                </div>
                <div className="text-2xl mb-2">{item.icon}</div>
                <h3 className="text-sm font-bold text-gray-900">{item.title}</h3>
                <p className="text-xs text-gray-500 mt-1.5 leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Features Grid ── */}
      <section id="features" className="py-16 sm:py-20 bg-gray-50 border-y border-gray-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-gray-900">Built for Enterprise Finance Teams</h2>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { icon: '🧮', title: 'Zero LLM Math', desc: '100% deterministic Python. AI is used only for document perception, never for calculations.' },
              { icon: '📄', title: 'Multimodal PDF Ingestion', desc: 'Upload digital or scanned invoices. Gemini Vision extracts header fields and line items.' },
              { icon: '📲', title: 'Slack HITL Escalation', desc: 'Interactive Block Kit cards with approve/reject buttons, routed to the authorized approver by seniority.' },
              { icon: '🛑', title: 'Closed PO Defense', desc: 'Clause CL-1 immediately halts billing against deleted or final-invoiced purchase orders.' },
              { icon: '📏', title: 'Smart UoM Conversion', desc: '23+ unit aliases with 2-hop graph conversion (Bags → MT → KG). Clause UOM-3 stops unmatchable units.' },
              { icon: '📊', title: 'Executive Dashboard', desc: 'KPI metrics, curated story cards, full-text search, status filters, and 1-click evidence modals.' },
              { icon: '🔐', title: 'Immutable Audit Trail', desc: 'Every event — match, escalation, approval, override — is timestamped in tamper-proof SQLite logs.' },
              { icon: '⚙️', title: 'Tolerance Policy Engine', desc: '15+ configurable clauses (PV, QV, BOTH, CUM, OR, ESC, APR) by value band and material category.' },
              { icon: '🔓', title: 'Controller Override (APR-1)', desc: 'Only authorized Financial Controllers can release stopped invoices with mandatory audit reasoning.' },
            ].map(f => (
              <div key={f.title} className="p-5 bg-white rounded-xl border border-gray-200 shadow-sm">
                <div className="text-xl mb-2">{f.icon}</div>
                <h3 className="text-sm font-bold text-gray-900">{f.title}</h3>
                <p className="text-xs text-gray-500 mt-1 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Trust & CTA ── */}
      <section className="py-16 sm:py-20">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-3xl font-bold text-gray-900">Ready to Stop Manual Matching?</h2>
          <p className="mt-4 text-gray-600 max-w-xl mx-auto">
            Start with 50 invoices/month for free. No credit card required. 
            See results in under 2 minutes.
          </p>
          <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4">
            <Link
              to="/app/dashboard"
              className="w-full sm:w-auto px-8 py-3.5 bg-brand-600 text-white text-base font-bold rounded-xl hover:bg-brand-700 transition-all shadow-lg shadow-brand-600/25 flex items-center justify-center gap-2"
            >
              <span>🚀</span> Start Free Now
            </Link>
            <Link
              to="/pricing"
              className="w-full sm:w-auto px-8 py-3.5 bg-white text-gray-700 text-base font-semibold rounded-xl border border-gray-200 hover:border-brand-300 hover:bg-brand-50 transition-all flex items-center justify-center gap-2"
            >
              View Pricing Plans
            </Link>
          </div>
          <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-gray-400 font-medium">
            <span>🔒 SOX / GST Audit-Ready</span>
            <span>•</span>
            <span>🧮 Zero AI Hallucination Math</span>
            <span>•</span>
            <span>📋 FIN-AP-07 v3.2 Compliant</span>
            <span>•</span>
            <span>💸 Free Tier — No Credit Card</span>
          </div>
        </div>
      </section>

      {/* ── Footer ── */}
      <footer className="bg-gray-900 text-gray-400 py-10 border-t">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid sm:grid-cols-3 gap-8">
            <div>
              <div className="flex items-center gap-2 mb-3">
                <span className="text-xl">🛡️</span>
                <span className="text-sm font-bold text-white">PolicyGuard AP</span>
              </div>
              <p className="text-xs leading-relaxed">
                Autonomous Three-Way Transaction Reconciliation. 
                Built with deterministic policy enforcement and multimodal AI perception.
              </p>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-gray-300 uppercase tracking-wider mb-3">Product</h4>
              <ul className="space-y-2 text-xs">
                <li><Link to="/app/dashboard" className="hover:text-white transition-colors">Dashboard</Link></li>
                <li><Link to="/app/upload" className="hover:text-white transition-colors">PDF Ingestion</Link></li>
                <li><Link to="/app/audit" className="hover:text-white transition-colors">Audit Trail</Link></li>
                <li><Link to="/pricing" className="hover:text-white transition-colors">Pricing</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-semibold text-gray-300 uppercase tracking-wider mb-3">Resources</h4>
              <ul className="space-y-2 text-xs">
                <li><a href="https://github.com/harshalpatil-IITGN/PolicyGuard_AP" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">GitHub</a></li>
                <li><span className="text-gray-500">API Docs (coming soon)</span></li>
                <li><span className="text-gray-500">Privacy Policy</span></li>
              </ul>
            </div>
          </div>
          <div className="mt-8 pt-6 border-t border-gray-800 text-xs text-center text-gray-500">
            © 2026 PolicyGuard AP. Built with FastAPI, React, Gemini AI & Slack.
          </div>
        </div>
      </footer>
    </div>
  );
}
