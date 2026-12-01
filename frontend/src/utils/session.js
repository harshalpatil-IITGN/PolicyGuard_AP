/**
 * Centralized session & tenant profile normalization utilities.
 * Ensures AuthPage, OnboardingWizard, AppLayout, and Supabase/SQLite stay 100% in sync.
 */

export function normalizeProfile(raw = {}) {
  const companyName =
    raw.company_name || raw.companyName || raw.name || 'My Enterprise Corp';
  const fullName =
    raw.full_name || raw.fullName || (raw.email ? raw.email.split('@')[0] : 'Enterprise User');
  const role = raw.role || 'ap_manager';
  const plan = raw.plan || 'Starter Free';
  const industry = raw.industry || 'Infrastructure & Heavy Manufacturing';
  const erpSystem = raw.erp_system || raw.erpSystem || 'SAP S/4HANA (MM/FI)';
  const currency = raw.currency || 'INR (₹)';
  const dataSource = raw.data_source || raw.dataSource || 'mock';
  const slackChannel = raw.slack_channel || raw.slackChannel || '#supervity_proj_1';
  const policyType = raw.policy_type || raw.policyType || 'fin_ap_07';

  const user = {
    email: raw.email || '',
    fullName,
    role,
    plan,
    companyName,
    userId: raw.user_id || raw.userId || raw.id || null,
    tenantId: raw.tenant_id || raw.tenantId || null,
  };

  const onboarding = {
    companyName,
    industry,
    erpSystem,
    currency,
    dataSource,
    slackChannel,
    policyType,
    plan,
    completedAt: raw.completedAt || new Date().toISOString(),
  };

  return { user, onboarding, companyName };
}

export function saveSessionFromProfile(raw = {}, { includeOnboarding = true } = {}) {
  const { user, onboarding, companyName } = normalizeProfile(raw);
  localStorage.setItem('policyguard_user', JSON.stringify(user));
  localStorage.setItem('policyguard_company', companyName);
  if (includeOnboarding) {
    localStorage.setItem('policyguard_onboarding', JSON.stringify(onboarding));
  } else {
    localStorage.removeItem('policyguard_onboarding');
  }
  return { user, onboarding, companyName };
}

export function loadStoredSession() {
  let user = null;
  let onboarding = null;
  let companyName = 'Ashvaka Industries Group';

  try {
    const savedCompany = localStorage.getItem('policyguard_company');
    if (savedCompany) companyName = savedCompany;

    const savedUser = localStorage.getItem('policyguard_user');
    if (savedUser) {
      user = JSON.parse(savedUser);
    }

    const savedOnboarding = localStorage.getItem('policyguard_onboarding');
    if (savedOnboarding) {
      const parsed = JSON.parse(savedOnboarding);
      onboarding = normalizeProfile({
        ...(user || {}),
        ...parsed,
        company_name: parsed.companyName || parsed.company_name || companyName,
      }).onboarding;
      companyName = onboarding.companyName;
    }
  } catch (e) {
    console.warn('Error loading stored session:', e);
  }

  return { user, onboarding, companyName };
}

export function clearSession() {
  localStorage.removeItem('policyguard_user');
  localStorage.removeItem('policyguard_company');
  localStorage.removeItem('policyguard_onboarding');
  localStorage.removeItem('policyguard_tenant');
  localStorage.removeItem('policyguard_workspace_mode');
}

export function getWorkspaceMode() {
  return localStorage.getItem('policyguard_workspace_mode') === 'company' ? 'company' : 'sandbox';
}

export function setWorkspaceMode(mode) {
  localStorage.setItem('policyguard_workspace_mode', mode === 'company' ? 'company' : 'sandbox');
}

export function getTenantHeaders(overrideMode = null) {
  const mode = overrideMode || getWorkspaceMode();
  if (mode === 'company') {
    const { user } = loadStoredSession();
    if (user?.tenantId) {
      return { 'X-Tenant-ID': user.tenantId };
    }
  }
  return { 'X-Tenant-ID': 'sandbox' };
}

export async function fetchAndSyncProfile(apiBase, email) {
  if (!email) return null;
  try {
    const res = await fetch(`${apiBase}/auth/profile?email=${encodeURIComponent(email)}`);
    if (!res.ok) return null;
    const data = await res.json();
    const profile = data.profile;
    if (profile && profile.email) {
      return saveSessionFromProfile(profile, { includeOnboarding: true });
    }
  } catch (e) {
    console.warn('Could not sync profile from backend:', e);
  }
  return null;
}
