# 📋 PolicyGuard AP — Development Roadmap & Action TO-DO List

> **Master Plan of Action & Progress Tracker**  
> *Track: From Sandbox Prototype → Production Multi-Tenant B2B SaaS.*  
> *Last Updated: 29 Nov 2026*

---

## 🧭 High-Level Implementation Phases

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            DEVELOPMENT PHASES                               │
├────────────────────┬────────────────────┬───────────────────────────────────┤
│ Phase 1: Public    │ Phase 2: Workspace │ Phase 3: Tenant Data & Uploads    │
│ Marketing & Funnel │ Personalization    │ (Bring Your Own Invoices)         │
│ [STATUS: 100% DONE]│ [STATUS: UP NEXT]  │ [STATUS: PLANNED]                 │
├────────────────────┼────────────────────┼───────────────────────────────────┤
│ Phase 4: Quota &   │ Phase 5: Team HITL │ Phase 6: Enterprise Integrations  │
│ Stripe Billing     │ & Approvals        │ (SAP / Oracle / GSTN)             │
│ [STATUS: PLANNED]  │ [STATUS: PLANNED]  │ [STATUS: FUTURE]                  │
└────────────────────┴────────────────────┴───────────────────────────────────┘
```

---

## ✅ Phase 1: Public Marketing & Conversion Funnel (COMPLETED)

- [x] **Step 1: Install React Router & URL Navigation**
  - Migrated from flat `useState` tab toggling to real URL routes (`/`, `/pricing`, `/demo`, `/auth`, `/onboarding`, `/app/*`).
  - Added `<BrowserRouter>`, `<Routes>`, and SPA fallback rewrites in `vercel.json`.
- [x] **Step 2: High-Converting Landing Page (`/`)**
  - Hero section: *"Stop Paying Wrong Invoices"*, trust badges, key performance metrics.
  - Pain $\to$ Solution cards (15-min checks $\to$ &lt;1.2s auto-pass; closed PO leakage $\to$ HOLD-1 payment block; phone interruptions $\to$ 1-click Slack cards).
  - 4-step visual flow & 9-card enterprise feature grid.
- [x] **Step 2b: Transparent Freemium Pricing Page (`/pricing`)**
  - Monthly vs. Annual billing toggle with 20% discount badge.
  - 3 Tiers: Starter (₹0 Free), Professional (₹4,999/mo), Enterprise (Custom).
  - 11-feature comparison matrix & interactive FAQ accordion.
- [x] **Step 3: Interactive Sandbox Demo Page (`/demo`)**
  - Dedicated sandbox environment with amber announcement banner.
  - 1-click `↺ Reset Sandbox` button.
  - Embedded tabs for 3-Way Match, PDF Vision Ingestion, and Live Audit Trail.
  - Bottom sticky conversion bar nudging towards account creation.
- [x] **Step 3b: Auth Page (`/auth`) & 4-Step Onboarding Wizard (`/onboarding`)**
  - Auth page with Sign In / Sign Up modes, Google OAuth UI, and enterprise role selectors.
  - 4-step wizard: 1. Organization $\to$ 2. Data Connection $\to$ 3. Slack HITL $\to$ 4. Policy Rules.
- [x] **Bugfix: Fixed `AppLayout.jsx` blank screen**
  - *Root Cause:* Missing `useState` import in `AppLayout.jsx` triggered `ReferenceError: useState is not defined`, crashing the entire React tree upon launching the workspace.
  - *Fix:* Added `import React, { useState, useEffect } from 'react';` and verified build (`✓ built in 1.18s`).

---

## 🚀 Phase 2: Workspace Personalization & Authentication (IN PROGRESS)

> **Goal:** Secure multi-tenant onboarding, authentication (Email + Google), profile inspection drawer displaying stored enterprise onboarding details, and dual-mode workspace handling.

- [x] **Task 2.1: Full Real User Authentication (Email + Password + Google Identity)**
  - Backend endpoints: `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/google`, `GET /api/auth/profile`.
  - Salted SHA-256 password hashing and secure verification.
  - Auto-routing: Existing users signing in go straight to `/app/dashboard`; new users signing up go to `/onboarding`.
  - Unrecognized email handler: If a non-existent email tries to sign in, backend returns 404 `USER_NOT_FOUND`, and frontend automatically switches to "Create Account" tab with email prefilled.
  - Google Authentication modal: supports existing or new Google identity profiles.
- [x] **Task 2.2: Tenant & Onboarding Profile Button & Drawer in AppLayout**
  - Replaced the `🏠 Home` button in `AppLayout.jsx` with a dedicated `👤 Profile` button.
  - Interactive profile drawer shows all stored onboarding details:
    - User Identity (Name, Work Email, Role badge).
    - Enterprise Organization (Company Name, Industry, ERP System, Base Currency).
    - Policy Engine Config (FIN-AP-07 v3.2, Strict Tolerances, 2-Way Match Threshold).
    - Connected Integrations (Slack channel, Deterministic Local DB).
    - Plan & Quotas (Starter Free with Upgrade link to `/pricing`).
    - Actions (Re-run Setup & Sign Out).
- [x] **Task 2.3: Dual-Mode Workspace Toggle (Sandbox Invoices vs. Uploaded Company Invoices)**
  - Added top workspace switcher banner in `Dashboard.jsx` (`🧪 Showcase Sandbox` vs `🏢 My Enterprise Queue`) and friendly empty-state upload card when a company queue has 0 invoices.

---

## 🗄️ Phase 3: Tenant Data & "Bring Your Own Invoices" (Multi-Tenancy)

> **Goal:** Separate User A's data from User B's data so each company has their own isolated invoice queue and audit trail.

- [x] **Task 3.1: Multi-Tenant Backend API Routing**
  - Added `tenant_id` column to `invoice_header` and `audit_log` (SQLite + Supabase PostgreSQL).
  - Updated `/api/invoices`, `/api/invoices/upload-pdf`, `/api/invoices/reset-all`, `/api/invoices/process-all`, and `/api/audit-logs` to isolate data by `X-Tenant-ID`.
- [ ] **Task 3.2: Custom CSV Table Uploader**
  - UI modal allowing users to drag & drop their ERP CSV extracts (`invoice_header.csv`, `invoice_line.csv`, `po_line.csv`, `goods_receipt.csv`).
  - Automated column mapping validator matching columns to the PolicyGuard schema.
- [ ] **Task 3.3: Direct PDF Ingestion to Company Queue**
  - Invoices uploaded via the PDF tab are automatically appended to the user's active invoice queue.

---

## 💳 Phase 4: Quota Management & Stripe Billing

> **Goal:** Enforce freemium limits (50 free invoices/mo) and collect payments for Professional upgrades.

- [ ] **Task 4.1: Monthly Quota Usage Meter**
  - Display progress bar on Dashboard: `42 / 50 free invoices processed this month`.
  - Show warning modal when quota reaches 100%.
- [ ] **Task 4.2: Stripe Checkout Integration**
  - Integrate Stripe test mode for the ₹4,999/month Professional plan.
  - Webhook listener to automatically upgrade tenant account to `plan: "professional"`.
- [ ] **Task 4.3: Feature Gating**
  - Lock Slack Interactive Decision Cards and Multi-page PDF AI Ingestion behind the Professional tier.

---

## 👥 Phase 5: Team Collaboration & Approver Roles

> **Goal:** AP managers invite category heads and controllers to approve marginal variances.

- [ ] **Task 5.1: Team Management Page (`/app/team`)**
  - Invite colleagues by email with designated roles (`AP Manager`, `Approver`, `CFO`, `Viewer`).
- [ ] **Task 5.2: Role-Based Filtering**
  - Procurement Heads only see invoices escalated to their value band.
  - Financial Controllers see halted invoices with the `APR-1` release override button.

---

## 📊 Quick Testing Cheat-Sheet for End Users

| Action to Test | URL | Expected Outcome |
| :--- | :--- | :--- |
| **Visit Public Landing** | `/` | Hero section, 3 pain cards, CTAs render smoothly. |
| **View Pricing Plans** | `/pricing` | 3 tiers, annual toggle (20% off), interactive FAQs. |
| **Test Sandbox Demo** | `/demo` | Live 3-way match, amber banner, PDF OCR, audit trail. |
| **Sign Up Flow** | `/auth?mode=signup` | Form validates company name & role, redirects to wizard. |
| **Onboarding Wizard** | `/onboarding` | 4 steps save choices to profile; launches workspace. |
| **Workspace Dashboard** | `/app/dashboard` | Shows customized company name, KPI metrics, invoice table. |
| **Reset Records** | Click *↺ Reset All* | All invoices set to Parked in 0.2s. |
| **Run PDF OCR Match** | `/app/upload` | Gemini extracts vendor data and runs 3-way match. |
