import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [mode, setMode] = useState(searchParams.get('mode') === 'signup' ? 'signup' : 'signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [role, setRole] = useState('ap_manager');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [customGoogleEmail, setCustomGoogleEmail] = useState('');

  useEffect(() => {
    if (searchParams.get('mode') === 'signup') {
      setMode('signup');
    }
  }, [searchParams]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    if (!email || !password) {
      setError('Please provide your work email and password.');
      setLoading(false);
      return;
    }

    const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

    try {
      if (mode === 'signin') {
        const res = await fetch(`${API_BASE}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email.trim(), password }),
        });

        if (res.status === 404) {
          // Unrecognized user! Automatically switch to "Create Account" tab as requested
          setMode('signup');
          setNotice(`No account found for "${email}". We've switched you to Create Account so you can register!`);
          setLoading(false);
          return;
        }

        if (res.status === 401) {
          setError('Incorrect password. Please verify your credentials and try again.');
          setLoading(false);
          return;
        }

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.detail || 'Sign in failed. Please try again.');
        }

        const data = await res.json();
        const profile = data.user || data.tenant || {};

        // Existing user successfully signed in -> persist session
        localStorage.setItem(
          'policyguard_user',
          JSON.stringify({
            email: profile.email || email,
            fullName: profile.full_name || email.split('@')[0],
            role: profile.role || 'ap_manager',
            plan: profile.plan || 'Starter Free',
            userId: profile.user_id,
            tenantId: profile.tenant_id,
          })
        );
        localStorage.setItem('policyguard_company', profile.company_name || 'My Enterprise Corp');
        localStorage.setItem(
          'policyguard_onboarding',
          JSON.stringify({
            companyName: profile.company_name || 'My Enterprise Corp',
            industry: profile.industry || 'Infrastructure & Heavy Manufacturing',
            erpSystem: profile.erp_system || 'SAP S/4HANA',
            currency: profile.currency || 'INR (₹)',
            slackChannel: profile.slack_channel || '#supervity_proj_1',
            policyType: profile.policy_type || 'fin_ap_07',
            plan: profile.plan || 'Starter Free',
            completedAt: new Date().toISOString(),
          })
        );

        // Redirect directly to dashboard (NOT to onboarding wizard!)
        navigate('/app/dashboard');
      } else {
        // mode === 'signup'
        if (!companyName.trim()) {
          setError('Please enter your company or organization name.');
          setLoading(false);
          return;
        }

        const res = await fetch(`${API_BASE}/api/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            password,
            company_name: companyName.trim(),
            full_name: fullName.trim() || email.split('@')[0],
            role,
            plan: 'Starter Free',
          }),
        });

        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          if (res.status === 400 && errData.detail?.includes('already exists')) {
            setError('An account with this email already exists. Please switch to Sign In.');
            setLoading(false);
            return;
          }
          throw new Error(errData.detail || 'Registration failed. Please try again.');
        }

        const data = await res.json();
        const profile = data.user || {};

        localStorage.setItem(
          'policyguard_user',
          JSON.stringify({
            email: profile.email || email,
            fullName: profile.full_name || fullName || email.split('@')[0],
            role: profile.role || role,
            plan: 'Starter Free',
            userId: profile.user_id,
            tenantId: profile.tenant_id,
          })
        );
        localStorage.setItem('policyguard_company', companyName);

        // New user goes to Onboarding Wizard to configure ERP & Slack
        navigate('/onboarding');
      }
    } catch (err) {
      console.error('Auth error:', err);
      setError(err.message || 'Unable to connect to authentication server.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleAuthSelect = async (selectedEmail, selectedName) => {
    setError(null);
    setNotice(null);
    setLoading(true);
    setShowGoogleModal(false);

    const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

    try {
      const res = await fetch(`${API_BASE}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: selectedEmail,
          full_name: selectedName || selectedEmail.split('@')[0],
          google_id: `g_${selectedEmail.replace(/[^a-zA-Z0-9]/g, '_')}`,
        }),
      });

      if (!res.ok) {
        throw new Error('Google OAuth service temporarily unavailable.');
      }

      const data = await res.json();
      const profile = data.user || {};

      localStorage.setItem(
        'policyguard_user',
        JSON.stringify({
          email: profile.email,
          fullName: profile.full_name,
          role: profile.role || 'ap_manager',
          plan: profile.plan || 'Starter Free',
          userId: profile.user_id,
          tenantId: profile.tenant_id,
        })
      );
      localStorage.setItem('policyguard_company', profile.company_name || 'Ashvaka Global Enterprises');

      if (data.is_new) {
        // Brand new Google user -> Send to onboarding
        navigate('/onboarding');
      } else {
        // Existing user -> Send directly to dashboard
        localStorage.setItem(
          'policyguard_onboarding',
          JSON.stringify({
            companyName: profile.company_name,
            industry: profile.industry || 'Infrastructure & Heavy Manufacturing',
            erpSystem: profile.erp_system || 'SAP S/4HANA',
            currency: profile.currency || 'INR (₹)',
            slackChannel: profile.slack_channel || '#supervity_proj_1',
            policyType: profile.policy_type || 'fin_ap_07',
            plan: profile.plan || 'Starter Free',
          })
        );
        navigate('/app/dashboard');
      }
    } catch (err) {
      console.error('Google auth error:', err);
      setError(err.message || 'Failed to authenticate via Google.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      {/* ── Brand Header ── */}
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center gap-2">
          <span className="text-3xl">🛡️</span>
          <span className="text-2xl font-extrabold text-gray-900 tracking-tight">PolicyGuard AP</span>
        </Link>
        <h2 className="mt-4 text-2xl font-bold tracking-tight text-gray-900">
          {mode === 'signup' ? 'Create your enterprise workspace' : 'Sign in to your account'}
        </h2>
        <p className="mt-1 text-xs text-gray-500">
          {mode === 'signup'
            ? 'Start free with 50 invoices/month. No credit card required.'
            : 'Access your 3-way match dashboard, audit trail, and escalations.'}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl rounded-2xl border border-gray-200 sm:px-10">
          {/* Mode Switcher Tabs */}
          <div className="flex border-b border-gray-200 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-all ${
                mode === 'signin'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
                setNotice(null);
              }}
              className={`flex-1 pb-3 text-sm font-semibold border-b-2 transition-all ${
                mode === 'signup'
                  ? 'border-brand-600 text-brand-700'
                  : 'border-transparent text-gray-400 hover:text-gray-600'
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Social Google Auth */}
          <button
            type="button"
            onClick={() => setShowGoogleModal(true)}
            className="w-full py-2.5 px-4 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.9c2.28-2.1 3.64-5.2 3.64-9.15z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.9-3.05c-1.08.72-2.45 1.16-4.03 1.16-3.1 0-5.74-2.09-6.68-4.91H1.21v3.15C3.26 21.46 7.34 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.32 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.56H1.21C.44 8.09 0 9.8 0 12s.44 3.91 1.21 5.44l4.11-3.15z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.54 1.21 6.56l4.11 3.15c.94-2.82 3.58-4.96 6.68-4.96z"
              />
            </svg>
            <span>Continue with Google</span>
          </button>

          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-gray-200"></div>
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-gray-400 font-medium">Or continue with email</span>
            </div>
          </div>

          {notice && (
            <div className="mb-4 p-3 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl font-medium flex items-start gap-2">
              <span className="text-base leading-none">💡</span>
              <div>{notice}</div>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Company / Organization Name</label>
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Ashvaka Industries Group"
                    className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Harshal Patil"
                    className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Your Primary Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-xl bg-white focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                  >
                    <option value="ap_manager">Accounts Payable (AP) Lead / Accountant</option>
                    <option value="procurement">Procurement Head / Category Manager</option>
                    <option value="controller">Financial Controller / CFO Office</option>
                    <option value="it_admin">IT / ERP Administrator</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Work Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-brand-600/20 disabled:opacity-50"
            >
              {loading ? 'Please wait...' : mode === 'signup' ? 'Create Account & Continue →' : 'Sign In to Workspace →'}
            </button>
          </form>

          {/* Quick Demo Bypass */}
          <div className="mt-6 pt-4 border-t border-gray-100 text-center">
            <p className="text-xs text-gray-500">
              Just want to test the product without an account?{' '}
              <Link to="/demo" className="text-brand-600 hover:text-brand-700 font-bold">
                Launch Sandbox Demo →
              </Link>
            </p>
          </div>
        </div>
      </div>

      {/* ── Google Account Selector Modal ── */}
      {showGoogleModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-gray-100 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.9c2.28-2.1 3.64-5.2 3.64-9.15z"/>
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.9-3.05c-1.08.72-2.45 1.16-4.03 1.16-3.1 0-5.74-2.09-6.68-4.91H1.21v3.15C3.26 21.46 7.34 24 12 24z"/>
                  <path fill="#FBBC05" d="M5.32 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.56H1.21C.44 8.09 0 9.8 0 12s.44 3.91 1.21 5.44l4.11-3.15z"/>
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.54 1.21 6.56l4.11 3.15c.94-2.82 3.58-4.96 6.68-4.96z"/>
                </svg>
                <h3 className="text-sm font-bold text-gray-900">Sign in with Google</h3>
              </div>
              <button
                onClick={() => setShowGoogleModal(false)}
                className="text-gray-400 hover:text-gray-600 text-sm p-1"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-gray-500 mb-4">
              Select an account to continue to PolicyGuard AP:
            </p>

            <div className="space-y-2 mb-4">
              {/* Account 1: Demo Executive (Existing) */}
              <button
                onClick={() => handleGoogleAuthSelect('demo.executive@enterprise.com', 'Alex Morgan')}
                className="w-full text-left p-3 rounded-xl border border-gray-200 hover:border-brand-500 hover:bg-brand-50/40 transition-all flex items-center gap-3 group"
              >
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                  AM
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-gray-800 group-hover:text-brand-700">Alex Morgan</div>
                  <div className="text-[11px] text-gray-500 truncate">demo.executive@enterprise.com</div>
                </div>
                <span className="text-[10px] bg-emerald-50 text-emerald-700 font-semibold px-2 py-0.5 rounded border border-emerald-200">
                  Existing
                </span>
              </button>

              {/* Account 2: Harshal Patil (New or existing) */}
              <button
                onClick={() => handleGoogleAuthSelect('harshal@enterprise.com', 'Harshal Patil')}
                className="w-full text-left p-3 rounded-xl border border-gray-200 hover:border-brand-500 hover:bg-brand-50/40 transition-all flex items-center gap-3 group"
              >
                <div className="w-8 h-8 rounded-full bg-purple-100 text-purple-700 flex items-center justify-center font-bold text-xs">
                  HP
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-bold text-gray-800 group-hover:text-brand-700">Harshal Patil</div>
                  <div className="text-[11px] text-gray-500 truncate">harshal@enterprise.com</div>
                </div>
                <span className="text-[10px] bg-blue-50 text-brand-700 font-semibold px-2 py-0.5 rounded border border-blue-200">
                  Google
                </span>
              </button>
            </div>

            {/* Custom Google Account input */}
            <div className="pt-3 border-t border-gray-100">
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                Or enter any Google work email:
              </label>
              <div className="flex gap-2">
                <input
                  type="email"
                  value={customGoogleEmail}
                  onChange={(e) => setCustomGoogleEmail(e.target.value)}
                  placeholder="your.email@gmail.com"
                  className="flex-1 px-3 py-1.5 text-xs border border-gray-300 rounded-lg outline-none focus:border-brand-500"
                />
                <button
                  disabled={!customGoogleEmail.trim()}
                  onClick={() => handleGoogleAuthSelect(customGoogleEmail.trim(), customGoogleEmail.split('@')[0])}
                  className="px-3 py-1.5 bg-brand-600 text-white text-xs font-bold rounded-lg hover:bg-brand-700 disabled:opacity-40"
                >
                  Go
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
