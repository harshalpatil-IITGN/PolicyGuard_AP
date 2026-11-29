import React, { useState, useEffect } from 'react';
import { NavLink, Link, Outlet, useLocation } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/app/dashboard', label: 'Dashboard',  icon: '📊' },
  { to: '/app/upload',    label: 'Upload PDF',  icon: '📄' },
  { to: '/app/audit',     label: 'Audit Trail', icon: '📋' },
];

export default function AppLayout() {
  const location = useLocation();
  const [companyName, setCompanyName] = useState('Ashvaka Industries Group');

  useEffect(() => {
    const saved = localStorage.getItem('policyguard_company');
    if (saved) setCompanyName(saved);
  }, [location]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* ── Top Header ── */}
      <header className="bg-brand-900 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-3 sm:py-4 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3 hover:opacity-95 transition-opacity">
            <span className="text-2xl">🛡️</span>
            <div>
              <h1 className="text-xl font-bold tracking-tight">PolicyGuard AP</h1>
              <p className="text-xs text-blue-200">Agentic AI • Three-Way Match Engine</p>
            </div>
          </Link>
          <div className="flex items-center gap-2 sm:gap-3 text-xs text-blue-200">
            <span className="hidden md:inline font-medium text-white/90">
              {companyName} • FIN-AP-07 v3.2
            </span>
            <Link
              to="/demo"
              className="px-2.5 py-1 rounded-lg bg-amber-500/80 hover:bg-amber-500 text-slate-900 font-bold transition-colors"
            >
              🧪 Sandbox
            </Link>
            <Link
              to="/"
              className="px-2.5 py-1 rounded-lg bg-blue-800/60 hover:bg-blue-700/80 text-white transition-colors font-medium"
            >
              🏠 Home
            </Link>
            <Link
              to="/pricing"
              className="px-2.5 py-1 rounded-lg bg-blue-800/60 hover:bg-blue-700/80 text-white transition-colors font-medium"
            >
              💳 Plans
            </Link>
          </div>
        </div>
      </header>

      {/* ── Navigation Bar ── */}
      <nav className="bg-white border-b shadow-sm">
        <div className="max-w-7xl mx-auto px-4 flex gap-1">
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  isActive
                    ? 'border-brand-600 text-brand-700 bg-blue-50'
                    : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                }`
              }
            >
              {item.icon} {item.label}
            </NavLink>
          ))}
        </div>
      </nav>

      {/* ── Page Content (child route renders here) ── */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 py-6">
        <Outlet />
      </main>

      {/* ── Footer ── */}
      <footer className="bg-gray-100 border-t text-center py-3 text-xs text-gray-500">
        PolicyGuard AP v1.0 • Business Date: 09 Oct 2026 18:00 IST • Zero LLM Math
      </footer>
    </div>
  );
}
