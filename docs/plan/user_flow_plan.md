# 🛡️ PolicyGuard AP — Full User Flow, Page Architecture & Freemium Pricing Plan

> **v2.0 Product Blueprint**
> *From anonymous visitor → onboarded user → paying customer.*
> *Status: Plan — awaiting developer approval before implementation.*

---

## Table of Contents

1. [The Core Problem With Today&#39;s App](#1-the-core-problem-with-todays-app)
2. [Target User Personas](#2-target-user-personas)
3. [Complete User Journey Map](#3-complete-user-journey-map)
4. [Page-by-Page Architecture](#4-page-by-page-architecture)
5. [Freemium Pricing Model](#5-freemium-pricing-model)
6. [Frontend Route Structure](#6-frontend-route-structure)
7. [Developer Requirements Checklist](#7-developer-requirements-checklist)
8. [End-to-End Testing Guide](#8-end-to-end-testing-guide)

---

## 1. The Core Problem With Today's App

### What exists today (3 internal tabs, zero user journey):

```
[ User opens policyguard-ap.vercel.app ]
           │
           ▼
┌──────────────────────────────────────────┐
│  App.jsx — Hardcoded header:             │
│  "Ashvaka Industries Group"              │
│  Tab 1: Dashboard (213 raw invoices)     │
│  Tab 2: Upload PDF                       │
│  Tab 3: Audit Trail                      │
└──────────────────────────────────────────┘
```

**Problems:**

- **No landing page:** A cold visitor hits a raw invoice table with zero context. They don't know what this product does, who it's for, or why they should care.
- **No onboarding:** There's no sign-up, no login, no way to separate "my company's data" from "your company's data."
- **No identity:** The header says "Ashvaka Industries Group" — a single hardcoded customer. A SaaS product must be tenant-neutral.
- **No pricing / conversion:** No way for a prospect to understand what's free vs. paid, or to subscribe.
- **No user roles:** An AP clerk, a Procurement Head, and a CFO all see the exact same 213-row table. There's no personalization.

---

## 2. Target User Personas

### Primary Personas (Decision Makers & Daily Users)

| Persona         | Title / Role                                 | Company Size                 | Pain Point                                                                                                                  | What They Want From PolicyGuard AP                                                                                  |
| :-------------- | :------------------------------------------- | :--------------------------- | :-------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| **Ravi**  | **AP Manager** (Accounts Payable Lead) | 200–5,000 employees         | Spends 15 min per invoice toggling across SAP screens, manually checking PO rates, GRN quantities, UoM conversions.         | A dashboard where invoices auto-clear or get routed to the right approver. Zero manual math.                        |
| **Meera** | **Procurement Head**                   | Mid-to-large enterprise      | Gets called on the phone every time an invoice has a 1.2% variance, breaking her focus. No context when asked to "approve." | Interactive Slack/Teams cards with full variance evidence — approve or reject in 5 seconds from her phone.         |
| **Amit**  | **CFO / Financial Controller**         | Infra / Manufacturing        | Worries about leakage (paying against closed POs), duplicate payments, and audit findings.                                  | Real-time visibility into what's auto-approved, what's escalated, what's halted — plus a tamper-proof audit trail. |
| **Priya** | **IT / ERP Admin**                     | Any enterprise on SAP/Oracle | Has to build custom ABAP reports or macros for 3-way matching. Dreads month-end.                                            | A plug-and-play SaaS that connects to ERP APIs and just works, without maintaining custom code.                     |

### Secondary Persona (Evaluator)

| Persona          | Title / Role                                                  | What They Need                                                                                                        |
| :--------------- | :------------------------------------------------------------ | :-------------------------------------------------------------------------------------------------------------------- |
| **Vikram** | **Consultant / Auditor** evaluating AP automation tools | A live interactive demo with real sample data to see the product's decision logic before recommending it to a client. |

---

## 3. Complete User Journey Map

```mermaid
flowchart TD
    A["🌐 Google Search / LinkedIn / Referral"] --> B["Landing Page (/)"]
    B --> C{"CTA Click"}
    C -->|"Try Free Demo"| D["Interactive Demo Page (/demo)"]
    C -->|"See Pricing"| E["Pricing Page (/pricing)"]
    C -->|"Sign Up"| F["Auth: Sign Up / Login (/auth)"]

    D --> D1["Sandbox Dashboard: 10 Sample Invoices"]
    D1 --> D2["Run Match → See Auto-Pass"]
    D2 --> D3["Upload PDF → See AI Extract"]
    D3 --> D4["Inspect Audit Trail"]
    D4 --> F

    E --> F
    F --> G["Onboarding Wizard (/onboarding)"]
    G --> G1["Step 1: Company Details"]
    G1 --> G2["Step 2: Connect ERP or Upload CSV"]
    G2 --> G3["Step 3: Configure Slack / Teams"]
    G3 --> G4["Step 4: Set Tolerance Policy & Approver Matrix"]
    G4 --> H["Authenticated App (/app)"]

    H --> H1["📊 Dashboard (/app/dashboard)"]
    H --> H2["📄 Upload PDF (/app/upload)"]
    H --> H3["📋 Audit Trail (/app/audit)"]
    H --> H4["⚙️ Settings (/app/settings)"]
    H --> H5["💳 Billing (/app/billing)"]
```

---

## 4. Page-by-Page Architecture

### Page 1: Landing Page (`/`)

**Purpose:** Convert cold visitors into demo users or sign-ups.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ NAVBAR: Logo   |  Product  |  Pricing  |  Demo  |  Docs  |  [Sign In]  [Try Free] │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  HERO SECTION                                                                │
│  Headline: "Stop Paying Wrong Invoices."                                     │
│  Subhead:  "AI-powered Three-Way Match clears 80% of invoices               │
│             autonomously. Catches closed-PO fraud. Routes                     │
│             exceptions to the right approver on Slack."                      │
│  [Try Interactive Demo →]       [Book a Walkthrough]                         │
│                                                                              │
│  ANIMATED DEMO GIF: Show a single invoice going from                        │
│  Parked → Processing → Passed in 1.2 seconds with confetti                  │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  PAIN → SOLUTION (3-Column)                                                  │
│  ┌────────────────┐  ┌────────────────┐  ┌────────────────┐                 │
│  │ ⏰ 15 min/invoice│ │ 🔓 Closed PO   │ │ 📱 Phone calls │                 │
│  │ Manual SAP      │ │ fraud slips     │ │ for approvals  │                 │
│  │ screen toggling  │ │ through        │ │ breaking focus │                 │
│  │      ↓          │ │      ↓          │ │      ↓         │                 │
│  │ ✅ < 1.2s auto  │ │ 🛡️ HOLD-1 auto │ │ 📲 1-click     │                 │
│  │ straight-through│ │ payment block   │ │ Slack approve  │                 │
│  └────────────────┘  └────────────────┘  └────────────────┘                 │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  HOW IT WORKS (4-Step Visual Pipeline)                                       │
│  1. Upload invoices  →  2. AI + Policy Engine  →                            │
│  3. Auto-route outcome  →  4. Audit trail locked                            │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  TRUST SIGNALS                                                               │
│  "Built on FIN-AP-07 v3.2 Corporate Policy"                                │
│  "Zero LLM Math — 100% Deterministic Verification"                         │
│  "SOX / GST e-Invoice Audit-Ready Logs"                                    │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│  FOOTER: © 2026 PolicyGuard AP  |  Privacy  |  Terms  |  GitHub            │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Key Design Decisions:**

- Headline speaks to the pain, not the technology. CFOs care about "wrong invoices," not "agentic AI."
- Two CTAs: *Try Interactive Demo* (low commitment) and *Book a Walkthrough* (high intent).
- Trust signals address the #1 objection: "Can I trust AI with my money?" → Answer: "It's not AI math. It's deterministic Python."

---

### Page 2: Interactive Demo Page (`/demo`)

**Purpose:** Let prospects experience the product without signing up. This is the **conversion engine**.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  DEMO BANNER: "🧪 You're in Sandbox Mode — 10 sample invoices loaded"      │
│  [Sign Up to use your own data →]                                           │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Exactly your existing Dashboard (KPI cards + 4 Story cards)                │
│  but limited to 10 curated sample invoices                                  │
│  with a persistent top banner reminding them this is demo data.             │
│                                                                              │
│  Upload PDF tab available with a sample PDF pre-loaded.                     │
│  Audit Trail tab shows the demo events.                                     │
│                                                                              │
│  Every 3rd action shows a soft upgrade prompt:                              │
│  "Want to match your own invoices? Sign up free →"                          │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Key Properties:**

- Zero sign-up friction. Runs entirely in-browser using a sandboxed demo dataset.
- Read-only backend calls to a fixed demo database (not the production ERP).
- After 3–5 interactions, a gentle CTA nudges toward sign-up.

---

### Page 3: Pricing Page (`/pricing`)

**Purpose:** Transparent freemium pricing. Convert demo users into paying customers.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│  "Simple, Transparent Pricing"                                               │
│  "Start free. Scale as your AP team grows."                                 │
│                                                                              │
│  ┌─────────────────┐  ┌──────────────────┐  ┌──────────────────┐           │
│  │   STARTER        │  │   PROFESSIONAL    │  │   ENTERPRISE     │           │
│  │   (Free Forever) │  │   ₹4,999/mo       │  │   Custom         │           │
│  │                  │  │                   │  │                  │           │
│  │  50 invoices/mo  │  │  2,000 invoices/mo│  │  Unlimited       │           │
│  │  3 users         │  │  15 users         │  │  Unlimited users │           │
│  │  CSV upload only │  │  ERP API + CSV    │  │  SAP/Oracle live │           │
│  │  Email alerts    │  │  Slack + Email    │  │  Slack + Teams   │           │
│  │  7-day audit log │  │  1-year audit log │  │  Perpetual audit │           │
│  │  —               │  │  PDF AI Ingestion │  │  Multimodal AI   │           │
│  │  —               │  │  Custom tolerance │  │  Custom policy   │           │
│  │  —               │  │  —                │  │  Dedicated CSM   │           │
│  │                  │  │                   │  │                  │           │
│  │  [Start Free]    │  │  [Start Trial]    │  │  [Contact Sales] │           │
│  └─────────────────┘  └──────────────────┘  └──────────────────┘           │
│                                                                              │
│  FAQ Section (Accordion)                                                    │
│  • "What happens when I exceed 50 invoices?"                               │
│  • "Can I export my audit trail?"                                          │
│  • "Is my data encrypted?"                                                 │
│  • "Do you support SAP S/4HANA?"                                          │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

**Pricing Rationale:**

| Dimension                  | Starter (Free)                                 | Professional (₹4,999/mo)               | Enterprise (Custom)                             |
| :------------------------- | :--------------------------------------------- | :-------------------------------------- | :---------------------------------------------- |
| **Target User**      | Small business / solo accountant trying it out | Mid-size company AP team (5–15 people) | Infra conglomerates with multi-plant operations |
| **Invoice Volume**   | 50/month                                       | 2,000/month                             | Unlimited                                       |
| **Data Input**       | Manual CSV upload                              | ERP API connector + CSV + PDF AI        | SAP RFC/OData + Oracle + PDF AI                 |
| **Approval Routing** | Email notifications                            | Slack Block Kit interactive cards       | Slack + MS Teams + WhatsApp                     |
| **Audit Retention**  | 7 days                                         | 1 year (SOX compliant)                  | Perpetual (8-year statutory)                    |
| **Support**          | Community / docs                               | Email + priority                        | Dedicated Customer Success Manager              |

---

### Page 4: Authentication (`/auth`)

**Purpose:** Sign-up / Login gate for the product workspace.

```
┌─────────────────────────────────────────┐
│                                         │
│  🛡️ PolicyGuard AP                      │
│                                         │
│  ┌───── Sign In ─────┬── Sign Up ────┐  │
│  │                   │               │  │
│  │  [Continue with   │  Company Name │  │
│  │   Google]         │  Work Email   │  │
│  │                   │  Password     │  │
│  │  ─── or ───       │  Role ▾       │  │
│  │                   │  (AP Manager/ │  │
│  │  Work Email       │   Procurement/│  │
│  │  Password         │   CFO/IT Admin│  │
│  │                   │               │  │
│  │  [Sign In]        │  [Create      │  │
│  │                   │   Account]    │  │
│  │  Forgot password? │               │  │
│  └───────────────────┴───────────────┘  │
│                                         │
│  "By signing up, you agree to our       │
│   Terms of Service and Privacy Policy"  │
│                                         │
└─────────────────────────────────────────┘
```

**Key Properties:**

- Google OAuth for 1-click enterprise sign-in (many companies use Google Workspace).
- Role selector during sign-up lets us personalize the dashboard view later.
- After sign-up → redirect to Onboarding Wizard.

---

### Page 5: Onboarding Wizard (`/onboarding`)

**Purpose:** Guide a new user from zero to a working reconciliation setup in 4 steps.

```
Step ● ● ○ ○   "Connect Your Data"

┌──────────────────────────────────────────────────────────────────────────────┐
│                                                                              │
│  Step 1 of 4: Your Company                                                  │
│  ┌────────────────────────────────┐                                         │
│  │  Company Name: [____________]  │                                         │
│  │  Industry:     [Manufacturing▾]│                                         │
│  │  ERP System:   [SAP S/4▾]     │                                         │
│  │  Currency:     [INR▾]          │                                         │
│  └────────────────────────────────┘                                         │
│                                              [Next →]                       │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Step 2 of 4: Connect Your Data                                             │
│  ┌────────────────────┐  ┌────────────────────┐                             │
│  │  📂 Upload CSVs     │  │  🔌 Connect ERP API │                             │
│  │  (Starter Plan)    │  │  (Pro/Enterprise)  │                             │
│  │                    │  │                    │                             │
│  │  Drag & drop your  │  │  SAP OData endpoint│                             │
│  │  invoice_header,   │  │  API key           │                             │
│  │  po_line, goods_   │  │  [Test Connection] │                             │
│  │  receipt CSVs      │  │                    │                             │
│  └────────────────────┘  └────────────────────┘                             │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Step 3 of 4: Notifications & Approvals                                     │
│  ┌────────────────────────────────┐                                         │
│  │  Slack Workspace: [Connect ▶]  │                                         │
│  │  Channel: #accounts-payable    │                                         │
│  │  — or —                        │                                         │
│  │  Email alerts: [admin@co.com]  │                                         │
│  └────────────────────────────────┘                                         │
│                                                                              │
├──────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Step 4 of 4: Policy & Approver Matrix                                      │
│  ┌────────────────────────────────┐                                         │
│  │  Use default FIN-AP-07 v3.2   │                                         │
│  │  tolerance thresholds?        │                                         │
│  │  [Yes, use defaults] [Custom] │                                         │
│  │                               │                                         │
│  │  Approver Matrix:             │                                         │
│  │  Band 1 Bulk: [name] [email]  │                                         │
│  │  Band 2 Service: [name] [email│                                         │
│  └────────────────────────────────┘                                         │
│                                              [🚀 Launch My Workspace]       │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

### Page 6: Authenticated App Workspace (`/app/...`)

**Purpose:** The real product — what users interact with daily after onboarding.

This is the **evolved version of your current 3-tab app**, but now:

- Wrapped in a sidebar layout (not a tab bar) for scalability.
- Shows the user's company name in the header (not "Ashvaka Industries Group").
- Role-aware: AP Managers see the full dashboard; Procurement Heads see only their escalation queue; CFOs see analytics.

```
┌──────────────────────────────────────────────────────────────────────────────┐
│  🛡️ PolicyGuard AP              [🔔 2]  [Acme Corp ▾]  [Ravi Patel ▾]     │
├──────────┬───────────────────────────────────────────────────────────────────┤
│          │                                                                   │
│ SIDEBAR  │  MAIN CONTENT AREA                                               │
│          │                                                                   │
│ 📊 Dash  │  (Your existing Dashboard.jsx with KPI cards,                    │
│ 📄 Upload│   story cards, search, filter, table)                            │
│ 📋 Audit │                                                                   │
│ 👥 Team  │  But now scoped to this tenant's data only.                      │
│ ⚙️ Config │                                                                   │
│ 💳 Plan  │                                                                   │
│          │                                                                   │
│ ──────── │                                                                   │
│ 🔗 Docs  │                                                                   │
│ 🚪 Logout│                                                                   │
│          │                                                                   │
└──────────┴───────────────────────────────────────────────────────────────────┘
```

**Sub-pages inside `/app`:**

| Route              | Page              | Description                                                                    |
| :----------------- | :---------------- | :----------------------------------------------------------------------------- |
| `/app/dashboard` | Invoice Dashboard | Your existing KPIs, 4 stories, search/filter, process/reset/release buttons.   |
| `/app/upload`    | PDF Ingestion     | Your existing UploadPDF.jsx — drag-and-drop, Gemini extract, live match.      |
| `/app/audit`     | Audit Trail       | Your existing AuditLogs.jsx — immutable event log with search.                |
| `/app/team`      | Team & Roles      | Invite colleagues, assign roles (AP Manager, Approver, Viewer, Admin).         |
| `/app/settings`  | Configuration     | Edit tolerance thresholds, approver matrix, Slack webhook URL, ERP connection. |
| `/app/billing`   | Billing & Plan    | Current plan, invoice history, upgrade/downgrade, payment method.              |

---

## 5. Freemium Pricing Model

### Revenue Architecture

```
┌───────────────────────────────────────────────────────────────────────────┐
│                        ACQUISITION FUNNEL                                 │
├───────────────────────────────────────────────────────────────────────────┤
│                                                                           │
│  AWARENESS → Landing Page organic traffic, LinkedIn posts, SEO            │
│      │                                                                    │
│      ▼                                                                    │
│  ACTIVATION → Interactive Demo (zero sign-up, instant value)              │
│      │                                                                    │
│      ▼                                                                    │
│  SIGN-UP → Free Starter plan (50 invoices/month, 3 users)                │
│      │                                                                    │
│      ▼                                                                    │
│  ENGAGEMENT → User processes invoices daily, gets hooked on STP speed     │
│      │                                                                    │
│      ▼                                                                    │
│  PAYWALL TRIGGER → "You've used 48/50 invoices this month"               │
│      │             "Unlock Slack escalation with Professional plan"       │
│      ▼                                                                    │
│  CONVERSION → Upgrade to Professional (₹4,999/mo)                        │
│      │                                                                    │
│      ▼                                                                    │
│  EXPANSION → Add more users, more plants → Enterprise (custom)           │
│                                                                           │
└───────────────────────────────────────────────────────────────────────────┘
```

### Feature Gating Logic (What's Free vs. Paid)

| Feature                      | Starter (Free)    | Professional | Enterprise       |
| :--------------------------- | :---------------- | :----------- | :--------------- |
| Three-Way Match Engine       | ✅ Full           | ✅ Full      | ✅ Full          |
| Dashboard + Search/Filter    | ✅                | ✅           | ✅               |
| Invoice volume               | 50/month          | 2,000/month  | Unlimited        |
| Data input: CSV upload       | ✅                | ✅           | ✅               |
| Data input: PDF AI Ingestion | ❌                | ✅           | ✅               |
| Data input: Live ERP API     | ❌                | ✅           | ✅               |
| Slack Escalation Cards       | ❌                | ✅           | ✅               |
| MS Teams Integration         | ❌                | ❌           | ✅               |
| Audit Trail retention        | 7 days            | 1 year       | Perpetual        |
| Team members                 | 3                 | 15           | Unlimited        |
| Custom tolerance policy      | ❌ (uses default) | ✅           | ✅               |
| Priority support             | ❌                | ✅ Email     | ✅ Dedicated CSM |
| SSO (SAML/OIDC)              | ❌                | ❌           | ✅               |
| API access                   | ❌                | ✅           | ✅               |

---

## 6. Frontend Route Structure

### Current State (No Routing)

```
App.jsx → useState("dashboard") → {Dashboard, UploadPDF, AuditLogs}
```

Everything is a tab toggle in one component. No URL-based navigation. No browser back button support.

### Target State (React Router)

```
/                       → LandingPage.jsx         (public)
/demo                   → DemoPage.jsx            (public, sandbox)
/pricing                → PricingPage.jsx          (public)
/auth                   → AuthPage.jsx             (public)
/onboarding             → OnboardingWizard.jsx     (authenticated, first-time)
/app                    → AppLayout.jsx            (authenticated shell)
  /app/dashboard        → Dashboard.jsx            (existing, enhanced)
  /app/upload           → UploadPDF.jsx            (existing)
  /app/audit            → AuditLogs.jsx            (existing)
  /app/team             → TeamPage.jsx             (new)
  /app/settings         → SettingsPage.jsx         (new)
  /app/billing          → BillingPage.jsx          (new)
```

### New Dependencies Required

```json
{
  "react-router-dom": "^6.x",        // URL-based routing
  "lucide-react": "^0.x",            // Icon library (replaces emoji icons)
  "@supabase/supabase-js": "^2.x"    // Auth + database (free tier)
}
```

> [!NOTE]
> **Why Supabase?** It provides **authentication (Google OAuth + email/password)**, **PostgreSQL database** (for multi-tenant user data), and **Row Level Security** (tenant isolation) — all on a generous free tier (50,000 monthly active users, 500 MB database). This replaces SQLite for user/tenant data while keeping the ERP matching engine on the existing local_erp.db.

---

## 7. Developer Requirements Checklist

### What You (the developer) Need to Provide or Set Up

#### A. Accounts & API Keys Needed

| Service                                         | Purpose                                | Free Tier?                  | Action Required                                                                                                                                                                               |
| :---------------------------------------------- | :------------------------------------- | :-------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Supabase**                              | User auth + tenant database            | ✅ Yes (50K MAU, 500 MB DB) | Create a project at [supabase.com](https://supabase.com). Provide `SUPABASE_URL` and `SUPABASE_ANON_KEY`.                                                                                  |
| **Google OAuth**                          | "Continue with Google" button          | ✅ Yes                      | Create OAuth 2.0 credentials in [Google Cloud Console](https://console.cloud.google.com/apis/credentials). Add redirect URI: `https://<your-supabase-project>.supabase.co/auth/v1/callback`. |
| **Stripe** *(optional, for paid plans)* | Subscription billing & payment         | ✅ Yes (test mode)          | Create account at [stripe.com](https://stripe.com). Provide `STRIPE_PUBLISHABLE_KEY` and `STRIPE_SECRET_KEY`.                                                                              |
| **Custom Domain** *(optional)*          | Professional URL (`policyguard.app`) | ~₹800/year                 | Purchase on [Namecheap](https://namecheap.com) or [Google Domains](https://domains.google) and point DNS to Vercel.                                                                             |

#### B. Environment Variables to Add

**Frontend (Vercel):**

```
VITE_API_URL=https://policyguard-backend-r6l1.onrender.com/api
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGci...
```

**Backend (Render) — Add to existing env vars:**

```
SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_KEY=eyJhbGci...   (service role key for server-side auth verification)
```

#### C. Database Schema (Supabase PostgreSQL)

The following tables are needed in Supabase for multi-tenant user management (separate from the ERP matching data):

```sql
-- Tenants (companies)
CREATE TABLE tenants (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  industry TEXT,
  erp_system TEXT,
  currency TEXT DEFAULT 'INR',
  plan TEXT DEFAULT 'starter',
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Users (team members)
CREATE TABLE users (
  id UUID REFERENCES auth.users PRIMARY KEY,
  tenant_id UUID REFERENCES tenants(id),
  full_name TEXT,
  email TEXT UNIQUE NOT NULL,
  role TEXT DEFAULT 'ap_manager',   -- ap_manager, approver, cfo, admin, viewer
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Enable Row Level Security
ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
```

#### D. Design Assets Needed

| Asset                   | Description                                           | Suggested Tool           |
| :---------------------- | :---------------------------------------------------- | :----------------------- |
| Product Logo            | Refined shield icon (not emoji 🛡️)                  | Figma / Canva            |
| Landing Page Hero Image | Screenshot or animated GIF of the dashboard in action | Screen recording → GIF  |
| OG Image                | Social share preview card (1200×630px)               | Canva template           |
| Favicon                 | 32×32 and 180×180 (apple-touch)                     | realfavicongenerator.net |

---

## 8. End-to-End Testing Guide

### How to Test the Entire User Flow as an End User

#### Test 1: Landing Page → Demo (Anonymous Visitor)

| Step | Action                                            | Expected Result                                                                                        |
| :--- | :------------------------------------------------ | :----------------------------------------------------------------------------------------------------- |
| 1    | Open `https://policyguard-ap.vercel.app/`       | Landing page loads with hero headline, pain→solution cards, and CTA buttons.                          |
| 2    | Click **"Try Interactive Demo →"**         | Redirected to `/demo`. Dashboard loads with 10 sample invoices and a yellow sandbox banner.          |
| 3    | Click **⚡ Run Live Match** on Story 1 card | Invoice `5105600001` status changes to **Passed** in < 2 seconds.                              |
| 4    | Click **📄 Upload PDF** tab                 | Upload tab loads. Upload `SankalpElectric...pdf`. Extracted data and match result display correctly. |
| 5    | Click **📋 Audit Trail** tab                | Events from steps 3–4 appear with timestamps.                                                         |
| 6    | After 3 interactions                              | A soft CTA banner appears: *"Want to match your own invoices? Sign up free →"*                      |

#### Test 2: Sign Up → Onboarding (New User)

| Step | Action                                                                            | Expected Result                                                                                       |
| :--- | :-------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------- |
| 1    | Click **"Sign Up"** from landing page or demo                               | Auth page loads with Sign In / Sign Up tabs.                                                          |
| 2    | Fill in: Company = "Test Corp", Email = your email, Password, Role = "AP Manager" | Account created. Redirect to `/onboarding`.                                                         |
| 3    | Complete Step 1 (Company Details)                                                 | "Test Corp" saved. Next step button enabled.                                                          |
| 4    | Complete Step 2 (Upload sample CSVs)                                              | CSVs parsed and loaded. Record count shown.                                                           |
| 5    | Skip Step 3 (Slack — optional)                                                   | Skippable. Proceeds to Step 4.                                                                        |
| 6    | Complete Step 4 (Use default policy)                                              | Click "Launch My Workspace". Redirect to `/app/dashboard`.                                          |
| 7    | Verify Dashboard                                                                  | Header shows "Test Corp", not "Ashvaka Industries Group". Your uploaded invoices appear in the table. |

#### Test 3: Daily Operations (Logged-In AP Manager)

| Step | Action                                    | Expected Result                                                                       |
| :--- | :---------------------------------------- | :------------------------------------------------------------------------------------ |
| 1    | Navigate to `/app/dashboard`            | KPI cards show correct counts for your tenant's invoices only.                        |
| 2    | Search for a specific vendor              | Table filters to matching rows.                                                       |
| 3    | Click **Match** on a Parked invoice | Status transitions: Parked → Processing → Passed/Escalated/Stopped.                 |
| 4    | If Escalated: check Slack                 | Interactive card appears in configured channel with Approve/Reject buttons.           |
| 5    | Click **Approve** in Slack          | Dashboard status updates to Passed. Audit trail records the Slack user and timestamp. |
| 6    | Navigate to `/app/audit`                | Full chronological event log visible with doc numbers, events, outcomes, and actors.  |
| 7    | Click **↺ Reset All to Parked**    | All invoice statuses reset. Confirm with Refresh.                                     |
| 8    | Navigate to `/app/billing`              | Current plan (Starter) displayed. Upgrade CTA shown.                                  |

#### Test 4: Pricing & Upgrade Flow

| Step | Action                                                          | Expected Result                                                           |
| :--- | :-------------------------------------------------------------- | :------------------------------------------------------------------------ |
| 1    | Navigate to `/pricing`                                        | Three-tier pricing cards displayed (Starter / Professional / Enterprise). |
| 2    | Click **"Start Trial"** on Professional                   | Redirect to Stripe Checkout (test mode) or in-app upgrade confirmation.   |
| 3    | Complete payment (use Stripe test card `4242 4242 4242 4242`) | Plan upgraded. Billing page shows "Professional" with next billing date.  |
| 4    | PDF Upload tab now unlocked                                     | Previously grayed-out "PDF AI Ingestion" feature is now accessible.       |

#### Test 5: Multi-User / Role-Based Access

| Step | Action                                             | Expected Result                                                                                          |
| :--- | :------------------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| 1    | Log in as AP Manager                               | Full dashboard with Match/Reset/Upload/Audit access.                                                     |
| 2    | Navigate to `/app/team`                          | Invite form visible. Send invite to a second email.                                                      |
| 3    | Accept invite on second account (role: "Approver") | Second user sees only escalated invoices assigned to them, not the full 213-row table.                   |
| 4    | Log in as CFO role                                 | CFO sees analytics summary (total passed value, leakage prevented), not individual row-level operations. |

---

## 9. Implementation Priority & Phasing

### Phase 1: MVP Public Face (1–2 weeks)

> *Goal: A visitor can land, understand the product, try a demo, and sign up.*

- [ ] Install `react-router-dom`. Migrate from tab state to URL routes.
- [ ] Build `LandingPage.jsx` with hero, pain→solution, how-it-works, trust signals.
- [ ] Build `DemoPage.jsx` wrapping existing Dashboard with sandbox banner + 10-invoice subset.
- [ ] Build `PricingPage.jsx` with 3-tier cards and FAQ accordion.
- [ ] Build `AuthPage.jsx` with email/password sign-up (Supabase Auth).
- [ ] Create `AppLayout.jsx` sidebar shell wrapping existing pages under `/app/...`.
- [ ] Update Vercel `vercel.json` for SPA routing on new paths.

### Phase 2: Multi-Tenancy & Onboarding (2–3 weeks)

> *Goal: Each company gets isolated data. New users are guided through setup.*

- [ ] Set up Supabase project with `tenants` and `users` tables.
- [ ] Build `OnboardingWizard.jsx` (4-step form).
- [ ] Add Google OAuth to Supabase Auth.
- [ ] Backend: Add JWT verification middleware to protect `/api/*` endpoints.
- [ ] Backend: Scope all ERP queries to the authenticated tenant's data.

### Phase 3: Billing & Feature Gating (1–2 weeks)

> *Goal: Free users hit limits. Paid users unlock features.*

- [ ] Integrate Stripe Checkout for Professional plan subscriptions.
- [ ] Build `BillingPage.jsx` showing plan, usage meter, and upgrade CTA.
- [ ] Add invoice counting middleware: block processing beyond plan limit.
- [ ] Gate PDF upload and Slack integration behind Professional plan.

### Phase 4: Team & Role-Based Access (1 week)

> *Goal: Multiple people from the same company use the product with appropriate permissions.*

- [ ] Build `TeamPage.jsx` with invite-by-email and role assignment.
- [ ] Implement role-based UI rendering (AP Manager vs. Approver vs. CFO views).
- [ ] Add Supabase RLS policies for tenant data isolation.

---

> [!IMPORTANT]
> **This plan does NOT require you to rebuild or throw away anything.** Your existing `Dashboard.jsx`, `UploadPDF.jsx`, and `AuditLogs.jsx` are preserved exactly as-is and placed inside the new `/app/...` authenticated layout. The landing page, demo, pricing, and auth pages are entirely **new additions** that wrap around your existing working product.
