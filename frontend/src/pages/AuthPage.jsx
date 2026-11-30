import React, { useState, useEffect, useRef } from 'react';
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

  // Google OAuth Client ID resolution (from .env or localStorage test key)
  const [googleClientId, setGoogleClientId] = useState(
    import.meta.env.VITE_GOOGLE_CLIENT_ID || localStorage.getItem('policyguard_google_client_id') || ''
  );
  const [showGcpModal, setShowGcpModal] = useState(false);
  const [inputClientId, setInputClientId] = useState('');
  const [copiedOrigin, setCopiedOrigin] = useState(false);
  const googleBtnContainerRef = useRef(null);

  useEffect(() => {
    if (searchParams.get('mode') === 'signup') {
      setMode('signup');
    }
  }, [searchParams]);

  // Decode Google ID Token (JWT)
  const parseGoogleJwt = (token) => {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        window
          .atob(base64)
          .split('')
          .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      return JSON.parse(jsonPayload);
    } catch (e) {
      console.error('Error decoding Google JWT:', e);
      return null;
    }
  };

  // Callback executed when the real Google OAuth consent popup completes
  const handleGoogleCredentialResponse = async (response) => {
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const idToken = response.credential;
      if (!idToken) {
        throw new Error('Google did not return an ID token.');
      }

      const payload = parseGoogleJwt(idToken);
      if (!payload || !payload.email) {
        throw new Error('Could not read user profile from Google ID token.');
      }

      const googleEmail = payload.email.toLowerCase();
      const googleName = payload.name || googleEmail.split('@')[0];
      const googleSub = payload.sub || 'google_user';

      const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

      const res = await fetch(`${API_BASE}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: googleEmail,
          full_name: googleName,
          google_id: googleSub,
          credential: idToken,
        }),
      });

      if (!res.ok) {
        throw new Error('Backend failed to verify or register Google account.');
      }

      const data = await res.json();
      const profile = data.user || {};

      localStorage.setItem(
        'policyguard_user',
        JSON.stringify({
          email: profile.email || googleEmail,
          fullName: profile.full_name || googleName,
          role: profile.role || 'ap_manager',
          plan: profile.plan || 'Starter Free',
          userId: profile.user_id,
          tenantId: profile.tenant_id,
        })
      );
      localStorage.setItem('policyguard_company', profile.company_name || `${googleName}'s Enterprise`);

      if (data.is_new) {
        navigate('/onboarding');
      } else {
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
      console.error('Google Sign-In Error:', err);
      setError(err.message || 'Google authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  // Initialize official Google Identity Services (GIS)
  useEffect(() => {
    let checkInterval = null;

    const setupGis = () => {
      if (window.google?.accounts?.id && googleClientId) {
        try {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: handleGoogleCredentialResponse,
            auto_select: false,
            cancel_on_tap_outside: true,
          });

          if (googleBtnContainerRef.current) {
            googleBtnContainerRef.current.innerHTML = '';
            window.google.accounts.id.renderButton(googleBtnContainerRef.current, {
              type: 'standard',
              theme: 'outline',
              size: 'large',
              text: 'continue_with',
              shape: 'rectangular',
              logo_alignment: 'left',
              width: '100%',
            });
          }
        } catch (e) {
          console.error('GIS initialization error:', e);
        }
      }
    };

    if (window.google?.accounts?.id) {
      setupGis();
    } else {
      checkInterval = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(checkInterval);
          setupGis();
        }
      }, 250);
    }

    return () => {
      if (checkInterval) clearInterval(checkInterval);
    };
  }, [googleClientId]);

  const handleSaveClientIdFromModal = () => {
    if (!inputClientId.trim()) return;
    const cleanId = inputClientId.trim();
    localStorage.setItem('policyguard_google_client_id', cleanId);
    setGoogleClientId(cleanId);
    setShowGcpModal(false);
    setNotice('✓ Google Client ID configured! Click the Google button to sign in.');
  };

  const handleCopyOrigins = () => {
    const origins = `${window.location.origin}\nhttps://policyguard-ap.vercel.app`;
    navigator.clipboard.writeText(origins);
    setCopiedOrigin(true);
    setTimeout(() => setCopiedOrigin(false), 2500);
  };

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
          // Unrecognized user! Automatically switch to "Create Account" tab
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

        navigate('/onboarding');
      }
    } catch (err) {
      console.error('Auth error:', err);
      setError(err.message || 'Unable to connect to authentication server.');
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

          {/* ── Real Google OAuth Section ── */}
          <div className="mb-2">
            {googleClientId ? (
              // When Client ID is configured, Google's official GIS button mounts here
              <div className="w-full flex justify-center min-h-[42px] overflow-hidden rounded-xl border border-gray-200 shadow-xs">
                <div ref={googleBtnContainerRef} className="w-full"></div>
              </div>
            ) : (
              // When Client ID is not yet configured, button opens step-by-step GCP setup modal
              <button
                type="button"
                onClick={() => setShowGcpModal(true)}
                className="w-full py-2.5 px-4 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 flex items-center justify-center gap-2 transition-all shadow-xs group"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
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
                <span className="text-[10px] bg-blue-50 text-brand-700 font-bold px-1.5 py-0.5 rounded border border-blue-200 ml-auto group-hover:bg-blue-100">
                  Connect GCP
                </span>
              </button>
            )}

            {googleClientId && (
              <div className="flex justify-end mt-1">
                <button
                  type="button"
                  onClick={() => setShowGcpModal(true)}
                  className="text-[11px] text-gray-400 hover:text-brand-600 underline"
                >
                  Configure / Change GCP Client ID
                </button>
              </div>
            )}
          </div>

          <div className="relative my-5">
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
              className="w-full mt-2 py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-brand-600/20 disabled:opacity-50 cursor-pointer"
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

      {/* ── Google Cloud Platform (GCP) OAuth Setup & Connect Modal ── */}
      {showGcpModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-50 p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div className="flex items-center gap-2">
                <span className="text-xl">🌐</span>
                <h3 className="text-sm font-bold text-gray-900">Configure Real Google OAuth 2.0</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGcpModal(false)}
                className="text-gray-400 hover:text-gray-600 text-sm p-1"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-gray-600 mt-3 leading-relaxed">
              To trigger the real Google Sign-In consent screen for yourself and your team, you need a <strong>Web Client ID</strong> from Google Cloud Console.
            </p>

            {/* Step-by-step guidance */}
            <div className="mt-4 space-y-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-gray-200">
                <div className="font-bold text-gray-800 mb-1">1. Open Google Cloud Console</div>
                <p className="text-gray-600 mb-2">
                  Go to <a href="https://console.cloud.google.com/apis/credentials" target="_blank" rel="noreferrer" className="text-brand-600 font-bold underline">GCP Credentials Dashboard ↗</a>, click <strong>+ Create Credentials</strong> &gt; <strong>OAuth client ID</strong>.
                </p>
                <div className="text-[11px] text-gray-500">
                  Select <em>Application type</em>: <strong>Web application</strong>.
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-gray-200">
                <div className="flex items-center justify-between mb-1">
                  <div className="font-bold text-gray-800">2. Set Authorized JavaScript Origins</div>
                  <button
                    type="button"
                    onClick={handleCopyOrigins}
                    className="text-[11px] text-brand-600 font-bold hover:underline"
                  >
                    {copiedOrigin ? '✓ Copied!' : 'Copy Origins'}
                  </button>
                </div>
                <p className="text-gray-600 mb-2">Under <em>Authorized JavaScript origins</em>, add both:</p>
                <div className="space-y-1 font-mono text-[11px] text-gray-700 bg-white p-2 rounded-lg border border-gray-200">
                  <div>http://localhost:5173</div>
                  <div>https://policyguard-ap.vercel.app</div>
                </div>
              </div>

              <div className="p-3 bg-brand-50/60 rounded-xl border border-brand-200">
                <div className="font-bold text-brand-900 mb-1">3. Paste Your Client ID Here (Instant Test)</div>
                <p className="text-brand-700 mb-2 text-[11px]">
                  Paste the generated Client ID (ends with <code>.apps.googleusercontent.com</code>):
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={inputClientId}
                    onChange={(e) => setInputClientId(e.target.value)}
                    placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxx.apps.googleusercontent.com"
                    className="flex-1 px-3 py-2 text-xs border border-gray-300 rounded-lg outline-none bg-white focus:ring-2 focus:ring-brand-500 font-mono"
                  />
                  <button
                    type="button"
                    disabled={!inputClientId.trim()}
                    onClick={handleSaveClientIdFromModal}
                    className="px-3.5 py-2 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-lg text-xs disabled:opacity-50 cursor-pointer"
                  >
                    Save & Connect
                  </button>
                </div>
              </div>

              <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-amber-900">
                <div className="font-bold mb-1">4. Permanent Deployment Setup</div>
                <p className="text-[11px] leading-relaxed">
                  Put this line in <code>frontend/.env</code> for local persistence, and add it to your <strong>Vercel Environment Variables</strong>:
                </p>
                <div className="mt-1 font-mono text-[11px] bg-white/80 p-2 rounded border border-amber-200 select-all">
                  VITE_GOOGLE_CLIENT_ID=your_client_id_here.apps.googleusercontent.com
                </div>
              </div>
            </div>

            <div className="mt-4 pt-3 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGcpModal(false)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
