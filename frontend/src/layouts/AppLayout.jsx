import React, { useState, useEffect } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';
import { API } from '../config';
import { clearSession, fetchAndSyncProfile, loadStoredSession } from '../utils/session';

const NAV_ITEMS = [
  { to: '/app/dashboard', label: 'Dashboard', icon: '📊' },
  { to: '/app/upload', label: 'Upload PDF', icon: '📄' },
  { to: '/app/audit', label: 'Audit Trail', icon: '📋' },
];

export default function AppLayout() {
  const location = useLocation();
  const [user, setUser] = useState(null);
  const [onboarding, setOnboarding] = useState(null);
  const [companyName, setCompanyName] = useState('Ashvaka Industries Group');
  const [isProfileOpen, setIsProfileOpen] = useState(false);

  useEffect(() => {
    const applyState = (session) => {
      if (session.user) {
        setUser(session.user);
      } else {
        setUser({
          fullName: 'Harshal Patil',
          email: 'admin@ashvaka.com',
          role: 'ap_manager',
          plan: 'Starter Free',
        });
      }

      if (session.onboarding) {
        setOnboarding(session.onboarding);
        setCompanyName(session.onboarding.companyName || session.companyName);
      } else {
        setCompanyName(session.companyName);
        setOnboarding({
          companyName: session.companyName,
          industry: 'Infrastructure & Heavy Manufacturing',
          erpSystem: 'SAP S/4HANA (MM/FI)',
          currency: 'INR (₹)',
          dataSource: 'mock',
          slackChannel: '#supervity_proj_1',
          policyType: 'fin_ap_07',
          plan: 'Starter Free',
        });
      }
    };

    const stored = loadStoredSession();
    applyState(stored);

    // Always pull latest saved onboarding/profile fields directly from backend DB
    if (stored.user?.email) {
      fetchAndSyncProfile(API, stored.user.email).then((synced) => {
        if (synced) applyState(synced);
      });
    }
  }, [location]);

  const handleSignOut = () => {
    clearSession();
    window.location.href = '/auth';
  };

  const getRoleLabel = (role) => {
    switch (role) {
      case 'controller':
        return 'Financial Controller (CFO Office)';
      case 'procurement':
        return 'Procurement Lead';
      case 'it_admin':
        return 'ERP / IT Administrator';
      case 'ap_manager':
      default:
        return 'Accounts Payable (AP) Lead';
    }
  };

  const getDataSourceLabel = (src) => {
    switch (src) {
      case 'csv':
        return 'Custom CSV Extracts';
      case 'api':
        return 'Live ERP API Connector';
      case 'mock':
      default:
        return 'Sandbox ERP Data';
    }
  };

  const getPolicyLabel = (policyType) => {
    if (!policyType || policyType === 'fin_ap_07') return 'FIN-AP-07 v3.2 (Strict)';
    if (policyType === 'custom') return 'Custom Category & Band Tolerances';
    return policyType;
  };

  const activePolicyShort =
    !onboarding?.policyType || onboarding.policyType === 'fin_ap_07'
      ? 'FIN-AP-07 v3.2'
      : 'Custom Policy';

  const userInitial = (user?.fullName || user?.email || 'U')[0].toUpperCase();

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* ── Top Header ── */}
      <header className="bg-brand-900 text-white shadow-lg sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 py-3 sm:py-3.5 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 hover:opacity-95 transition-opacity">
            <span className="text-2xl">🛡️</span>
            <div>
              <h1 className="text-xl font-bold tracking-tight">PolicyGuard AP</h1>
              <p className="text-xs text-blue-200">Agentic AI • Three-Way Match Engine</p>
            </div>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3 text-xs text-blue-200">
            <span className="hidden md:inline font-medium text-white/90">
              {companyName} • {activePolicyShort}
            </span>

            {/* Sandbox Quick Link */}
            <Link
              to="/demo"
              className="px-2.5 py-1 rounded-lg bg-amber-500/80 hover:bg-amber-500 text-slate-900 font-bold transition-colors shadow-xs"
            >
              🧪 Sandbox
            </Link>

            {/* 👤 Replaced Home button with Profile Button displaying stored onboarding details */}
            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              className="flex items-center gap-2 px-3 py-1 rounded-lg bg-blue-800 hover:bg-blue-700 text-white transition-all font-semibold shadow-xs border border-blue-400/40 hover:border-blue-300"
              title="View User & Onboarding Profile"
            >
              <div className="w-5 h-5 rounded-full bg-emerald-400 text-brand-900 flex items-center justify-center font-black text-[11px]">
                {userInitial}
              </div>
              <span>Profile</span>
            </button>

            {/* Pricing Plans Link */}
            <Link
              to="/pricing"
              className="px-2.5 py-1 rounded-lg bg-blue-800/60 hover:bg-blue-700/80 text-white transition-colors font-medium"
            >
              💳 Plans
            </Link>

            {/* Sign Out Button */}
            <button
              onClick={handleSignOut}
              title="Sign out"
              className="px-2 py-1 rounded-lg bg-rose-500/30 hover:bg-rose-500/50 text-rose-200 transition-colors font-medium"
            >
              🚪
            </button>
          </div>
        </div>
      </header>

      {/* ── Navigation Bar ── */}
      <nav className="bg-white border-b shadow-xs sticky top-[58px] z-30">
        <div className="max-w-7xl mx-auto px-4 flex gap-1">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  isActive
                    ? 'border-brand-600 text-brand-700 bg-blue-50/70 font-bold'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`
              }
            >
              {item.icon} {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* ── Page Content ── */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">
        <Outlet />
      </main>

      {/* ── Footer ── */}
      <footer className="bg-gray-100 border-t text-center py-3 text-xs text-gray-500">
        PolicyGuard AP v1.0 • Business Date: 09 Oct 2026 18:00 IST • Zero LLM Math
      </footer>

      {/* ── User & Onboarding Profile Slide-over / Modal ── */}
      {isProfileOpen && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex justify-end z-50 animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => setIsProfileOpen(false)}
            aria-hidden="true"
          />

          <div className="relative w-full max-w-md bg-white h-full shadow-2xl flex flex-col z-10 overflow-y-auto animate-in slide-in-from-right duration-200 border-l border-gray-200">
            {/* Drawer Header */}
            <div className="p-6 bg-slate-900 text-white flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-500 text-slate-950 flex items-center justify-center font-black text-xl shadow-md">
                  {userInitial}
                </div>
                <div>
                  <h2 className="text-base font-bold text-white leading-tight">
                    {user?.fullName || 'Enterprise Lead'}
                  </h2>
                  <p className="text-xs text-blue-200 font-mono mt-0.5 truncate max-w-[200px]">
                    {user?.email || 'admin@ashvaka.com'}
                  </p>
                  <div className="mt-1.5 flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span className="text-[11px] font-semibold text-emerald-300">
                      {getRoleLabel(user?.role)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsProfileOpen(false)}
                className="text-gray-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition-colors"
                title="Close"
              >
                ✕
              </button>
            </div>

            {/* Profile Content */}
            <div className="p-6 space-y-6 flex-1">
              {/* Organization & Onboarding Details */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <span>🏢</span> Enterprise Configuration
                  </h3>
                  <Link
                    to="/onboarding"
                    onClick={() => setIsProfileOpen(false)}
                    className="text-xs text-brand-600 hover:text-brand-700 font-bold"
                  >
                    Edit in Wizard ↗
                  </Link>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-gray-200 space-y-3">
                  <div className="flex justify-between items-start text-xs border-b border-gray-200/60 pb-2">
                    <span className="text-gray-500 font-medium">Company Name:</span>
                    <span className="font-bold text-gray-900 text-right">
                      {onboarding?.companyName || companyName}
                    </span>
                  </div>

                  <div className="flex justify-between items-start text-xs border-b border-gray-200/60 pb-2">
                    <span className="text-gray-500 font-medium">Industry Sector:</span>
                    <span className="font-semibold text-gray-800 text-right">
                      {onboarding?.industry || 'Infrastructure & Heavy Manufacturing'}
                    </span>
                  </div>

                  <div className="flex justify-between items-start text-xs border-b border-gray-200/60 pb-2">
                    <span className="text-gray-500 font-medium">ERP Connection:</span>
                    <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 text-right">
                      {onboarding?.erpSystem || 'SAP S/4HANA'}
                    </span>
                  </div>

                  <div className="flex justify-between items-start text-xs border-b border-gray-200/60 pb-2">
                    <span className="text-gray-500 font-medium">Base Currency:</span>
                    <span className="font-bold text-gray-900">
                      {onboarding?.currency || 'INR (₹)'}
                    </span>
                  </div>

                  <div className="flex justify-between items-start text-xs">
                    <span className="text-gray-500 font-medium">Data Source:</span>
                    <span className="font-semibold text-gray-800 text-right">
                      {getDataSourceLabel(onboarding?.dataSource)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Policy & Rules Config */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-1.5">
                  <span>🛡️</span> Active Policy Engine
                </h3>
                <div className="bg-slate-50 rounded-2xl p-4 border border-gray-200 space-y-3 text-xs">
                  <div className="flex justify-between items-center border-b border-gray-200/60 pb-2">
                    <span className="text-gray-500 font-medium">Policy Standard:</span>
                    <span className="font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 text-right">
                      {getPolicyLabel(onboarding?.policyType)}
                    </span>
                  </div>

                  <div className="flex justify-between items-center border-b border-gray-200/60 pb-2">
                    <span className="text-gray-500 font-medium">Tolerance Bounds:</span>
                    <span className="font-semibold text-gray-700">Price ±0% • Qty ±0%</span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-gray-500 font-medium">Auto-Post Threshold:</span>
                    <span className="font-semibold text-gray-700">2-Way Match &lt; ₹10,000</span>
                  </div>
                </div>
              </div>

              {/* Slack & Notifications */}
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3 flex items-center gap-1.5">
                  <span>🔔</span> Notifications & Escalation
                </h3>
                <div className="bg-slate-50 rounded-2xl p-4 border border-gray-200 space-y-3 text-xs">
                  <div className="flex justify-between items-center border-b border-gray-200/60 pb-2">
                    <span className="text-gray-500 font-medium">Slack Channel:</span>
                    <span className="font-mono font-bold text-gray-800 bg-white px-2 py-0.5 rounded border border-gray-200">
                      {onboarding?.slackChannel || '#supervity_proj_1'}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-gray-500 font-medium">Interactive Cards:</span>
                    <span className="text-emerald-700 font-bold flex items-center gap-1">
                      <span>✓</span> Enabled (APR-1 Override)
                    </span>
                  </div>
                </div>
              </div>

              {/* Subscription Plan */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
                    <span>💳</span> Subscription Plan
                  </h3>
                  <Link
                    to="/pricing"
                    onClick={() => setIsProfileOpen(false)}
                    className="text-xs text-brand-600 hover:text-brand-700 font-bold"
                  >
                    View All Plans →
                  </Link>
                </div>

                <div className="bg-linear-to-br from-brand-50 to-blue-50/60 rounded-2xl p-4 border border-brand-200 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-extrabold text-brand-900">
                      {user?.plan || onboarding?.plan || 'Starter Free'}
                    </div>
                    <div className="text-xs text-brand-700">50 invoices/mo • Deterministic Engine</div>
                  </div>
                  <Link
                    to="/pricing"
                    onClick={() => setIsProfileOpen(false)}
                    className="px-3 py-1.5 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
                  >
                    Upgrade
                  </Link>
                </div>
              </div>
            </div>

            {/* Drawer Actions */}
            <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between gap-3">
              <Link
                to="/onboarding"
                onClick={() => setIsProfileOpen(false)}
                className="flex-1 py-2.5 px-3 bg-white border border-gray-300 rounded-xl text-center text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors shadow-xs"
              >
                ⚙️ Re-run Setup
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="py-2.5 px-4 bg-rose-50 border border-rose-200 rounded-xl text-xs font-bold text-rose-700 hover:bg-rose-100 transition-colors shadow-xs"
              >
                Sign Out 🚪
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
