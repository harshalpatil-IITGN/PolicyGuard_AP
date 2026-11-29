import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import Dashboard from './Dashboard';
import UploadPDF from './UploadPDF';
import AuditLogs from './AuditLogs';
import { API } from '../config';

export default function DemoPage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState(null);

  const resetSandbox = async () => {
    setResetting(true);
    setResetMsg(null);
    try {
      const res = await fetch(`${API}/invoices/reset-all`, { method: 'POST' });
      if (!res.ok) throw new Error(await res.text());
      setResetMsg('✅ All sandbox records successfully reset to Parked!');
      setTimeout(() => setResetMsg(null), 4000);
    } catch (e) {
      setResetMsg(`❌ Reset failed: ${e.message}`);
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* ── Top Sandbox Announcement Banner ── */}
      <div className="bg-gradient-to-r from-amber-500 via-amber-600 to-amber-700 text-white px-4 py-2.5 text-xs shadow-md">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 font-medium">
          <div className="flex items-center gap-2 text-center sm:text-left">
            <span className="text-base">🧪</span>
            <span>
              <strong>Sandbox Demo Mode:</strong> Test live 3-way matching, PDF OCR extraction, and policy enforcement with zero setup.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={resetSandbox}
              disabled={resetting}
              className="px-2.5 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-white font-semibold transition-colors flex items-center gap-1 border border-white/20"
            >
              {resetting ? '⏳ Resetting...' : '↺ Reset Sandbox'}
            </button>
            <Link
              to="/auth?mode=signup"
              className="px-3 py-1 bg-white text-amber-900 rounded-lg font-bold hover:bg-amber-50 transition-colors shadow-sm"
            >
              Sign Up Free →
            </Link>
          </div>
        </div>
      </div>

      {/* ── Sandbox Navigation Header ── */}
      <header className="bg-brand-900 text-white shadow-lg sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3 sm:py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2 hover:opacity-90 transition-opacity">
              <span className="text-2xl">🛡️</span>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-lg font-bold tracking-tight">PolicyGuard AP</h1>
                  <span className="px-2 py-0.5 text-[10px] uppercase font-extrabold bg-amber-400 text-slate-900 rounded-md">
                    Sandbox
                  </span>
                </div>
                <p className="text-[11px] text-blue-200">Three-Way Match Verification Engine</p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-3 text-xs">
            <Link
              to="/"
              className="px-2.5 py-1.5 rounded-lg bg-blue-800/60 hover:bg-blue-700 text-white font-medium transition-colors"
            >
              🏠 Home
            </Link>
            <Link
              to="/pricing"
              className="px-2.5 py-1.5 rounded-lg bg-blue-800/60 hover:bg-blue-700 text-white font-medium transition-colors"
            >
              💳 Pricing
            </Link>
            <Link
              to="/auth"
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white font-bold transition-colors shadow-sm"
            >
              Sign In
            </Link>
          </div>
        </div>

        {/* Tab Bar inside Sandbox */}
        <div className="bg-brand-950/50 border-t border-brand-800/50 px-4">
          <div className="max-w-7xl mx-auto flex gap-1">
            {[
              { id: 'dashboard', label: '📊 3-Way Match Engine', desc: 'Reconcile Invoices' },
              { id: 'upload', label: '📄 Native PDF Ingestion', desc: 'Gemini AI Vision' },
              { id: 'audit', label: '📋 Live Audit Trail', desc: 'Tamper-Proof Logs' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-all flex items-center gap-2 ${
                  activeTab === tab.id
                    ? 'border-emerald-400 text-white bg-white/10'
                    : 'border-transparent text-blue-200 hover:text-white hover:bg-white/5'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Optional feedback banner */}
      {resetMsg && (
        <div className="max-w-7xl mx-auto px-4 mt-3 w-full">
          <div className="p-2.5 text-xs rounded-lg bg-emerald-100 text-emerald-800 border border-emerald-300 font-medium">
            {resetMsg}
          </div>
        </div>
      )}

      {/* ── Guided Evaluator Tips ── */}
      <div className="max-w-7xl mx-auto px-4 mt-4 w-full">
        <div className="bg-blue-50 border border-blue-200 rounded-xl p-3.5 text-xs text-blue-900 flex flex-col md:flex-row md:items-center justify-between gap-2 shadow-sm">
          <div className="flex items-center gap-2">
            <span className="text-base">💡</span>
            <span>
              <strong>Evaluator Guide:</strong> Test <strong>Story 1</strong> (Clean pass in &lt;1.2s), <strong>Story 2</strong> (Marginal variance with Slack escalation), or <strong>Story 3</strong> (Closed PO hard stop).
            </span>
          </div>
          <div className="text-slate-600 text-[11px] font-medium">
            Running against SQLite mock ERP (2,028 master records)
          </div>
        </div>
      </div>

      {/* ── Main Tab Content ── */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-5">
        {activeTab === 'dashboard' && <Dashboard />}
        {activeTab === 'upload' && <UploadPDF />}
        {activeTab === 'audit' && <AuditLogs />}
      </main>

      {/* ── Persistent Sandbox Conversion Bar ── */}
      <div className="bg-gradient-to-r from-slate-900 via-brand-950 to-slate-900 text-white border-t border-slate-800 py-4 px-4 sticky bottom-0 z-30 shadow-2xl">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <div>
            <div className="font-bold text-sm text-white">Ready to automate your own company's invoices?</div>
            <p className="text-slate-300 text-[11px] mt-0.5">
              Connect your SAP/Oracle data or upload your vendor bills. Free tier includes 50 invoices/month.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Link
              to="/pricing"
              className="px-3 py-2 bg-slate-800 hover:bg-slate-700 text-white rounded-lg font-medium transition-colors border border-slate-700"
            >
              View Pricing
            </Link>
            <Link
              to="/auth?mode=signup"
              className="px-4 py-2 bg-brand-500 hover:bg-brand-400 text-white rounded-lg font-bold transition-all shadow-md flex items-center gap-1.5"
            >
              <span>🚀</span> Start Free (50/mo)
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
