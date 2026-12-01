import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { API } from '../config';
import { fetchAndSyncProfile, loadStoredSession, saveSessionFromProfile } from '../utils/session';

export default function OnboardingWizard() {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState(null);
  const [fullName, setFullName] = useState('');
  const [role, setRole] = useState('ap_manager');
  const [companyName, setCompanyName] = useState('Ashvaka Industries Group');
  const [industry, setIndustry] = useState('Infrastructure & Heavy Manufacturing');
  const [erpSystem, setErpSystem] = useState('SAP S/4HANA (MM/FI)');
  const [currency, setCurrency] = useState('INR (₹)');
  const [dataSource, setDataSource] = useState('mock'); // 'mock' | 'csv' | 'api'
  const [slackConnected, setSlackConnected] = useState(true);
  const [slackChannel, setSlackChannel] = useState('#supervity_proj_1');
  const [policyType, setPolicyType] = useState('fin_ap_07'); // 'fin_ap_07' | 'custom'

  useEffect(() => {
    const applySession = (session) => {
      if (session?.user) {
        if (session.user.fullName) setFullName(session.user.fullName);
        else if (session.user.email) {
          setFullName(session.user.email.split('@')[0].replace('.', ' ').replace(/\b\w/g, (l) => l.toUpperCase()));
        }
        if (session.user.role) setRole(session.user.role);
      }
      if (session?.onboarding) {
        if (session.onboarding.companyName) setCompanyName(session.onboarding.companyName);
        if (session.onboarding.industry) setIndustry(session.onboarding.industry);
        if (session.onboarding.erpSystem) setErpSystem(session.onboarding.erpSystem);
        if (session.onboarding.currency) setCurrency(session.onboarding.currency);
        if (session.onboarding.dataSource) setDataSource(session.onboarding.dataSource);
        if (session.onboarding.slackChannel) setSlackChannel(session.onboarding.slackChannel);
        if (session.onboarding.policyType) setPolicyType(session.onboarding.policyType);
      } else if (session?.companyName) {
        setCompanyName(session.companyName);
      }
    };

    const stored = loadStoredSession();
    applySession(stored);

    if (stored.user?.email) {
      fetchAndSyncProfile(API, stored.user.email).then((synced) => {
        if (synced) applySession(synced);
      });
    }
  }, []);

  const handleFinish = async () => {
    setSubmitting(true);
    setSaveError(null);
    const { user: userSession } = loadStoredSession();
    const resolvedName = fullName.trim() || userSession?.fullName || 'Enterprise User';
    const resolvedRole = role || userSession?.role || 'ap_manager';
    const resolvedCompany = companyName.trim() || 'My Enterprise Corp';

    const payload = {
      company_name: resolvedCompany,
      industry,
      erp_system: erpSystem,
      currency,
      data_source: dataSource,
      slack_channel: slackChannel,
      policy_type: policyType,
      email: userSession?.email,
      full_name: resolvedName,
      role: resolvedRole,
      plan: userSession?.plan || 'Starter Free',
    };

    try {
      const res = await fetch(`${API}/auth/onboard`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || 'Failed to save workspace configuration to database.');
      }
      const data = await res.json();
      if (data.tenant) {
        localStorage.setItem('policyguard_tenant', JSON.stringify(data.tenant));
      }
      saveSessionFromProfile({ ...payload, ...(data.tenant || {}) }, { includeOnboarding: true });
      navigate('/app/dashboard');
    } catch (err) {
      console.error('Backend onboarding sync error:', err);
      setSaveError('Could not persist settings to database. Please ensure the backend is running and try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
      {/* ── Top Header ── */}
      <header className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl">🛡️</span>
          <span className="text-lg font-bold text-gray-900 tracking-tight">PolicyGuard AP</span>
          <span className="ml-2 px-2 py-0.5 text-[10px] font-extrabold uppercase bg-brand-100 text-brand-800 rounded">
            Setup Wizard
          </span>
        </div>
        <div className="text-xs text-gray-500 font-medium">
          Step {step} of 4
        </div>
      </header>

      {/* ── Main Container ── */}
      <div className="flex-1 max-w-2xl mx-auto w-full px-4 py-8 flex flex-col justify-center">
        {/* Progress Tracker */}
        <div className="mb-8">
          <div className="flex items-center justify-between text-xs font-semibold text-gray-500 mb-2">
            <span className={step >= 1 ? 'text-brand-700' : ''}>1. Organization</span>
            <span className={step >= 2 ? 'text-brand-700' : ''}>2. ERP Connection</span>
            <span className={step >= 3 ? 'text-brand-700' : ''}>3. Slack & HITL</span>
            <span className={step >= 4 ? 'text-brand-700' : ''}>4. Policy Rules</span>
          </div>
          <div className="w-full bg-gray-200 h-2 rounded-full overflow-hidden">
            <div
              className="bg-brand-600 h-full transition-all duration-300"
              style={{ width: `${(step / 4) * 100}%` }}
            ></div>
          </div>
        </div>

        {/* ── Step 1: Organization & User Profile ── */}
        {step === 1 && (
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-lg space-y-5">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Workspace & Organization Profile</h2>
              <p className="text-xs text-gray-500 mt-1">
                Tell us about yourself and your company to customize your 3-way match policies and role-based permissions.
              </p>
            </div>

            <div className="space-y-4">
              {/* User Identity */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Your Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none"
                    placeholder="e.g. Harshal Patil"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Your Primary Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-xl bg-white focus:ring-2 focus:ring-brand-500 outline-none"
                  >
                    <option value="ap_manager">Accounts Payable (AP) Lead / Accountant</option>
                    <option value="procurement">Procurement Head / Category Manager</option>
                    <option value="controller">Financial Controller / CFO Office</option>
                    <option value="it_admin">IT / ERP Administrator</option>
                  </select>
                </div>
              </div>

              {/* Company Details */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Company / Group Name</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none"
                  placeholder="e.g. Ashvaka Industries Group"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Industry Sector</label>
                <select
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-gray-300 rounded-xl bg-white focus:ring-2 focus:ring-brand-500 outline-none"
                >
                  <option>Infrastructure & Heavy Manufacturing</option>
                  <option>Construction & Engineering (EPC)</option>
                  <option>Automotive & Component Fabrication</option>
                  <option>Chemicals, Oil & Gas</option>
                  <option>Consumer Goods & Retail</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Primary ERP System</label>
                  <select
                    value={erpSystem}
                    onChange={(e) => setErpSystem(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-xl bg-white focus:ring-2 focus:ring-brand-500 outline-none"
                  >
                    <option>SAP S/4HANA (MM/FI)</option>
                    <option>SAP ECC 6.0</option>
                    <option>Oracle NetSuite</option>
                    <option>Microsoft Dynamics 365</option>
                    <option>Custom / CSV Extracts</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Base Currency</label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-xl bg-white focus:ring-2 focus:ring-brand-500 outline-none"
                  >
                    <option>INR (₹)</option>
                    <option>USD ($)</option>
                    <option>EUR (€)</option>
                    <option>GBP (£)</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-4 flex justify-end">
              <button
                onClick={() => setStep(2)}
                className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md"
              >
                Next: Connect Data →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 2: Connect Data ── */}
        {step === 2 && (
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-lg space-y-5">
            <div>
              <h2 className="text-xl font-bold text-gray-900">How would you like to connect your ERP data?</h2>
              <p className="text-xs text-gray-500 mt-1">
                PolicyGuard AP needs Purchase Orders (`EKPO`), Goods Receipts (`MSEG`), and Invoices (`RBKP/RSEG`).
              </p>
            </div>

            <div className="space-y-3">
              {[
                {
                  id: 'mock',
                  title: '🧪 Preloaded Sandbox ERP Data (Recommended for Testing)',
                  desc: 'Includes 2,028 realistic enterprise master records across 10 tables, ready for instant matching.',
                },
                {
                  id: 'csv',
                  title: '📂 Upload Custom CSV Table Extracts',
                  desc: 'Export your PO and GRN lines from your ERP and upload them directly via dashboard.',
                },
                {
                  id: 'api',
                  title: '🔌 Live ERP API Connector (SAP S/4HANA OData / RFC)',
                  desc: 'Connect via encrypted webhook/REST gateway. (Available on Pro & Enterprise plans).',
                },
              ].map(opt => (
                <label
                  key={opt.id}
                  onClick={() => setDataSource(opt.id)}
                  className={`block p-4 rounded-xl border cursor-pointer transition-all ${
                    dataSource === opt.id
                      ? 'border-brand-600 bg-brand-50/40 ring-1 ring-brand-500'
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="dataSource"
                      checked={dataSource === opt.id}
                      onChange={() => setDataSource(opt.id)}
                      className="text-brand-600"
                    />
                    <div>
                      <div className="text-xs font-bold text-gray-900">{opt.title}</div>
                      <p className="text-[11px] text-gray-500 mt-0.5">{opt.desc}</p>
                    </div>
                  </div>
                </label>
              ))}
            </div>

            <div className="pt-4 flex justify-between">
              <button
                onClick={() => setStep(1)}
                className="px-4 py-2 border border-gray-300 text-gray-600 text-xs font-semibold rounded-xl hover:bg-gray-50"
              >
                ← Back
              </button>
              <button
                onClick={() => setStep(3)}
                className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md"
              >
                Next: Slack & HITL →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 3: Slack & HITL ── */}
        {step === 3 && (
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-lg space-y-5">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Setup Human-in-the-Loop Approval Routing</h2>
              <p className="text-xs text-gray-500 mt-1">
                Marginal variances are routed directly to authorized approvers via Slack interactive Block Kit cards.
              </p>
            </div>

            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <span>✅</span> Slack App Connected: <strong>Supervity_Proj_1</strong>
              </div>
              <p className="text-[11px] text-emerald-700">
                Backend webhook endpoint `/api/slack/interact` is configured and listening for 1-click Approve / Reject decisions.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Target Slack Channel</label>
              <input
                type="text"
                value={slackChannel}
                onChange={(e) => setSlackChannel(e.target.value)}
                className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none"
                placeholder="#accounts-payable or #procurement-approvals"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Notifications will include line-by-line price and quantity variance evidence.
              </p>
            </div>

            <div className="pt-4 flex justify-between">
              <button
                onClick={() => setStep(2)}
                className="px-4 py-2 border border-gray-300 text-gray-600 text-xs font-semibold rounded-xl hover:bg-gray-50"
              >
                ← Back
              </button>
              <button
                onClick={() => setStep(4)}
                className="px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md"
              >
                Next: Policy Rules →
              </button>
            </div>
          </div>
        )}

        {/* ── Step 4: Policy Rules ── */}
        {step === 4 && (
          <div className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-200 shadow-lg space-y-5">
            <div>
              <h2 className="text-xl font-bold text-gray-900">Enforce Your Tolerance Policy</h2>
              <p className="text-xs text-gray-500 mt-1">
                Determine the deterministic thresholds for auto-clearing, escalation, and payment stops.
              </p>
            </div>

            <div className="space-y-3">
              <label
                onClick={() => setPolicyType('fin_ap_07')}
                className={`block p-4 rounded-xl border cursor-pointer transition-all ${
                  policyType === 'fin_ap_07'
                    ? 'border-brand-600 bg-brand-50/40 ring-1 ring-brand-500'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="policyType"
                    checked={policyType === 'fin_ap_07'}
                    onChange={() => setPolicyType('fin_ap_07')}
                    className="text-brand-600 mt-0.5"
                  />
                  <div>
                    <div className="text-xs font-bold text-gray-900">
                      Standard Corporate Policy FIN-AP-07 v3.2 (Recommended)
                    </div>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      Includes 15+ proven clauses: Closed PO hard stop (`CL-1`), weighbridge bulk aggregate tolerance (`QV-1`),
                      zero-tolerance service contracts (`REC-2`), and cumulative budget controls (`CUM-1`).
                    </p>
                  </div>
                </div>
              </label>

              <label
                onClick={() => setPolicyType('custom')}
                className={`block p-4 rounded-xl border cursor-pointer transition-all ${
                  policyType === 'custom'
                    ? 'border-brand-600 bg-brand-50/40 ring-1 ring-brand-500'
                    : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="radio"
                    name="policyType"
                    checked={policyType === 'custom'}
                    onChange={() => setPolicyType('custom')}
                    className="text-brand-600 mt-0.5"
                  />
                  <div>
                    <div className="text-xs font-bold text-gray-900">Custom Category & Band Tolerances</div>
                    <p className="text-[11px] text-gray-500 mt-1">
                      Customize tolerance percentages for Bulk, Capex, Manufactured, and Services in Settings.
                    </p>
                  </div>
                </div>
              </label>
            </div>

            {saveError && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
                {saveError}
              </div>
            )}

            <div className="pt-4 flex justify-between">
              <button
                onClick={() => setStep(3)}
                className="px-4 py-2 border border-gray-300 text-gray-600 text-xs font-semibold rounded-xl hover:bg-gray-50"
              >
                ← Back
              </button>
              <button
                onClick={handleFinish}
                disabled={submitting}
                className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition-all shadow-lg shadow-emerald-600/25 flex items-center gap-1.5 disabled:opacity-50"
              >
                <span>{submitting ? '⏳' : '🚀'}</span> {submitting ? 'Saving to Database...' : 'Launch My Enterprise Workspace'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── Footer ── */}
      <footer className="text-center py-4 text-xs text-gray-400 border-t bg-white">
        Need assistance with your setup? Contact support@policyguard.app
      </footer>
    </div>
  );
}
