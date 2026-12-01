import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { API } from '../config';

export default function AuthPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Modes: 'signin' | 'signup' | 'forgot' | 'reset'
  const initialMode = searchParams.get('reset_token')
    ? 'reset'
    : searchParams.get('mode') === 'signup'
    ? 'signup'
    : 'signin';

  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState(searchParams.get('reset_token') || '');

  // Password visibility state
  const [showPassword, setShowPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [devResetLink, setDevResetLink] = useState(null);

  // Google OAuth Client ID resolution
  const [googleClientId] = useState(
    import.meta.env.VITE_GOOGLE_CLIENT_ID || localStorage.getItem('policyguard_google_client_id') || ''
  );
  const googleBtnContainerRef = useRef(null);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    if (searchParams.get('reset_token')) {
      setMode('reset');
      setResetToken(searchParams.get('reset_token'));
    } else if (searchParams.get('mode') === 'signup') {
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
      const activeMode = modeRef.current === 'signup' ? 'signup' : 'signin';

      const res = await fetch(`${API}/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: googleEmail,
          full_name: googleName,
          google_id: googleSub,
          credential: idToken,
          mode: activeMode,
        }),
      });

      if (res.status === 404) {
        // Brand new Google user clicked Sign In -> redirect them to Create Account tab
        setMode('signup');
        setEmail(googleEmail);
        setNotice(
          `No account found for "${googleEmail}". We've switched you to Create Account — click "Continue with Google" again or set a password below to register!`
        );
        setLoading(false);
        return;
      }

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
        // Send to onboarding wizard so they can configure their company & ERP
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

  // Always keep latest callback accessible without re-calling google.accounts.id.initialize()
  useEffect(() => {
    window.__policyguardGisCallback = handleGoogleCredentialResponse;
  });

  // Initialize official Google Identity Services (GIS) once & render button cleanly
  useEffect(() => {
    if (!googleClientId || (mode !== 'signin' && mode !== 'signup')) {
      return;
    }

    let checkInterval = null;

    const setupGis = () => {
      if (!window.google?.accounts?.id) return;
      try {
        if (window.__policyguardGisInitId !== googleClientId) {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: (resp) => window.__policyguardGisCallback?.(resp),
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          window.__policyguardGisInitId = googleClientId;
        }

        if (googleBtnContainerRef.current) {
          const parentWidth = googleBtnContainerRef.current.parentElement?.clientWidth || 360;
          const btnWidth = Math.min(400, Math.max(240, Math.floor(parentWidth)));
          googleBtnContainerRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(googleBtnContainerRef.current, {
            type: 'standard',
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: btnWidth,
          });
        }
      } catch (e) {
        console.error('GIS initialization error:', e);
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
  }, [googleClientId, mode]);

  // Handle Sign In & Sign Up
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

    try {
      if (mode === 'signin') {
        const res = await fetch(`${API}/auth/login`, {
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
          setError('Incorrect password. Please verify your credentials or click "Forgot password?".');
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
        const res = await fetch(`${API}/auth/register`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: email.trim(),
            password,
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
            fullName: profile.full_name || email.split('@')[0],
            role: profile.role || 'ap_manager',
            plan: 'Starter Free',
            userId: profile.user_id,
            tenantId: profile.tenant_id,
          })
        );
        localStorage.setItem('policyguard_company', profile.company_name || 'My Enterprise Corp');

        // Forward new account to onboarding to configure Name, Role, Company, and ERP!
        navigate('/onboarding');
      }
    } catch (err) {
      console.error('Auth error:', err);
      setError(err.message || 'Unable to connect to authentication server.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Forgot Password Request
  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setDevResetLink(null);

    if (!email) {
      setError('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });

      if (res.status === 404) {
        setError(`No account found registered with "${email}". Please verify your email address.`);
        setLoading(false);
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Failed to dispatch reset request.');
      }

      const data = await res.json();
      setNotice(data.message || `Password reset instructions have been sent to ${email}.`);
      if (data.reset_link) {
        setDevResetLink(data.reset_link);
      }
    } catch (err) {
      console.error('Forgot password error:', err);
      setError(err.message || 'Could not send reset email. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Reset Password Submit
  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!newPassword || newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API}/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          new_password: newPassword,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.detail || 'Password reset failed.');
      }

      const data = await res.json();
      setNotice('✓ ' + (data.message || 'Password successfully updated!'));
      setTimeout(() => {
        setMode('signin');
        setPassword('');
        setNewPassword('');
        setConfirmPassword('');
      }, 1500);
    } catch (err) {
      console.error('Reset password error:', err);
      setError(err.message || 'Invalid or expired password reset link.');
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
          {mode === 'signup'
            ? 'Create your enterprise workspace'
            : mode === 'forgot'
            ? 'Reset your password'
            : mode === 'reset'
            ? 'Set a new password'
            : 'Sign in to your account'}
        </h2>
        <p className="mt-1 text-xs text-gray-500">
          {mode === 'signup'
            ? 'Start free with 50 invoices/month. No credit card required.'
            : mode === 'forgot'
            ? "Enter your work email address and we'll send you a password reset link."
            : mode === 'reset'
            ? 'Choose a strong password with at least 6 characters.'
            : 'Access your 3-way match dashboard, audit trail, and escalations.'}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 shadow-xl rounded-2xl border border-gray-200 sm:px-10">
          {/* Mode Switcher Tabs (Only in signin & signup modes) */}
          {(mode === 'signin' || mode === 'signup') && (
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
          )}

          {/* ── Real Google OAuth Section (Only in signin / signup) ── */}
          {(mode === 'signin' || mode === 'signup') && (
            <div className="mb-2">
              {googleClientId ? (
                // Google GIS official button container
                <div className="w-full flex justify-center min-h-[44px]">
                  <div ref={googleBtnContainerRef} className="flex justify-center"></div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setError('Google OAuth Client ID is not configured in .env yet.')}
                  className="w-full py-2.5 px-4 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 bg-white hover:bg-gray-50 flex items-center justify-center gap-2 transition-all shadow-xs"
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
                </button>
              )}

              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200"></div>
                </div>
                <div className="relative flex justify-center text-xs uppercase">
                  <span className="bg-white px-2 text-gray-400 font-medium">Or continue with email</span>
                </div>
              </div>
            </div>
          )}

          {notice && (
            <div className="mb-4 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-medium flex items-start gap-2">
              <span className="text-base leading-none">✓</span>
              <div>{notice}</div>
            </div>
          )}

          {devResetLink && (
            <div className="mb-4 p-3 bg-blue-50 border border-blue-200 text-blue-900 text-xs rounded-xl font-medium space-y-1">
              <div className="font-bold flex items-center gap-1">
                <span>🔗</span> Password Reset Link (Instant Test):
              </div>
              <p className="text-[11px] text-blue-700">
                Click below to open the password reset screen:
              </p>
              <a
                href={devResetLink}
                className="inline-block text-xs font-bold text-brand-600 hover:text-brand-800 underline break-all mt-1"
              >
                {devResetLink}
              </a>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl font-medium">
              {error}
            </div>
          )}

          {/* ── Form: Sign In & Sign Up ── */}
          {(mode === 'signin' || mode === 'signup') && (
            <form onSubmit={handleSubmit} className="space-y-4">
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
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-gray-700">Password</label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setError(null);
                        setNotice(null);
                        setDevResetLink(null);
                      }}
                      className="text-xs text-brand-600 hover:text-brand-700 font-semibold transition-colors"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>

                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    className="w-full pl-3.5 pr-10 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 focus:border-brand-500 outline-none transition-all"
                  />
                  {/* Eye Toggle Button */}
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 focus:outline-none p-1 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full mt-2 py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-brand-600/20 disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Please wait...' : mode === 'signup' ? 'Create Account & Continue →' : 'Sign In to Workspace →'}
              </button>
            </form>
          )}

          {/* ── Form: Forgot Password ── */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Enter Your Registered Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-brand-600/20 disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Sending email...' : 'Send Password Reset Link →'}
              </button>

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-xs text-gray-500 hover:text-gray-800 font-semibold transition-colors"
                >
                  ← Back to Sign In
                </button>
              </div>
            </form>
          )}

          {/* ── Form: Set New Password (Reset) ── */}
          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">New Password</label>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="At least 6 characters"
                    className="w-full pl-3.5 pr-10 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(!showNewPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                  >
                    {showNewPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l18 18" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Confirm New Password</label>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-type new password"
                  className="w-full px-3.5 py-2 text-xs border border-gray-300 rounded-xl focus:ring-2 focus:ring-brand-500 outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold rounded-xl transition-all shadow-md shadow-brand-600/20 disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Updating password...' : 'Save Password & Sign In →'}
              </button>

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setError(null);
                    setNotice(null);
                  }}
                  className="text-xs text-gray-500 hover:text-gray-800 font-semibold transition-colors"
                >
                  ← Back to Sign In
                </button>
              </div>
            </form>
          )}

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
    </div>
  );
}
