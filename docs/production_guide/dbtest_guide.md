# 🗄️ Supabase PostgreSQL Migration, Monitoring & Auth DB Test Guide

> **PolicyGuard AP — Cloud Database Playbook**  
> *Migrating from local SQLite (`local_erp.db` & `audit.db`) to persistent **Supabase PostgreSQL** so you can visually monitor records, reset/delete test users in 1 click, and keep production data persistent across Render deploys.*

---

## 🎯 Why Migrate to Supabase?

| Feature | Local SQLite (`local_erp.db`) | Supabase PostgreSQL (`supabase`) |
| :--- | :--- | :--- |
| **Visual Table Management** | Requires CLI or local DB viewer | Built-in **Airtable-like Table Editor** in browser |
| **Testing Repeated Sign-Ups** | Hard to delete test user rows on live Render disk | **2-click row delete** in `users` table (or SQL query) |
| **Cloud Persistence (Render)** | Ephemeral disk wipes new users/logs on sleep | **100% permanent** cloud PostgreSQL storage |
| **Live Monitoring** | Local log files only | Real-time **Logs, API & SQL Editor** dashboard |
| **Cost** | $0 | **$0 Free Tier** (500 MB DB, unlimited API requests) |

---

## 🛠️ Step 1: Create Your Free Supabase Project

1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard) and sign in with GitHub.
2. Click **New Project**.
3. Fill in:
   - **Organization**: Your personal org
   - **Name**: `policyguard-ap`
   - **Database Password**: Generate or enter a strong password (**save this password — you will put it in your `DATABASE_URL`!** Avoid special URL characters like `@`, `#`, `/` in the password, or URL-encode them).
   - **Region**: Choose the region closest to your Render backend (e.g., **South Asia (Mumbai)** or **Singapore**).
4. Click **Create new project** and wait ~1–2 minutes for provisioning to finish.

---

## 🔗 Step 2: Get the Correct Connection String (`DATABASE_URL`)

> [!IMPORTANT]
> Render Free Tier and many Windows networks run over **IPv4**, whereas Supabase's *Direct Connection* uses IPv6 by default. Always copy the **Session Pooler** URI (port `5432`) so it connects reliably from both your laptop and Render!

1. Inside your Supabase project, click the **Connect** button in the top toolbar (or go to **Project Settings** $\to$ **Database**).
2. Select **Connection String** $\to$ **Type: URI**.
3. Under **Method**, switch from *Direct connection* to **Session pooler** (or **Transaction pooler**).
   - It will look like:
     ```text
     postgresql://postgres.[YOUR_PROJECT_REF]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres
     ```
4. Replace `[YOUR-PASSWORD]` with the database password you created in Step 1.

---

## ⚙️ Step 3: Configure Environment Variables

### 1. Local Development ([`backend/.env`](file:///e:/Hackathons/Supervity/Track_A2__Three_Way_Match/backend/.env))
Open `backend/.env` and update/add these two lines:

```env
ERP_DATA_SOURCE=supabase
DATABASE_URL=postgresql://postgres.[YOUR_PROJECT_REF]:[YOUR_PASSWORD]@aws-0-[REGION].pooler.supabase.com:5432/postgres
```

### 2. Live Production (Render Dashboard)
1. Open your backend service in [Render Dashboard](https://dashboard.render.com/).
2. Go to **Environment** $\to$ **Environment Variables**.
3. Update `ERP_DATA_SOURCE` to `supabase`.
4. Add `DATABASE_URL` with the same **Session Pooler** URI from Step 2.
5. Click **Save Changes** (wait to redeploy until after Step 4 pushes the initial data).

---

## 🚀 Step 4: Run the One-Command Data Migration

We built [`backend/scripts/migrate_to_supabase.py`](file:///e:/Hackathons/Supervity/Track_A2__Three_Way_Match/backend/scripts/migrate_to_supabase.py) to automatically:
1. Create all **14 tables** (`tenants`, `users`, `password_resets`, `audit_log`, and all 10 ERP tables) with matching constraints and lookup indexes in Supabase.
2. Upload every record from `data/local_erp.db` and `data/audit.db` into Supabase.

Run this command from your project root (`e:\Hackathons\Supervity\Track_A2__Three_Way_Match`):

```powershell
backend\venv\Scripts\python.exe backend\scripts\migrate_to_supabase.py
```

### Expected Output
You should see a verification summary table confirming 100% row parity:

```text
Connecting to Supabase PostgreSQL...
Connected successfully!

Table                  |  SQLite Rows | Supabase Rows
-------------------------------------------------------
tenants                |            2 |             2
users                  |            2 |             2
password_resets        |            1 |             1
vendor                 |           14 |            14
material               |           34 |            34
unit_conversion        |           12 |            12
po_header              |          180 |           180
po_line                |          372 |           372
goods_receipt          |          386 |           386
invoice_header         |          213 |           213
invoice_line           |          432 |           432
prior_invoice          |          346 |           346
approver_matrix        |            8 |             8
audit_log              |           12 |            12

Migration completed successfully!
```

*(Note: Re-running this script is safe — it uses `ON CONFLICT DO NOTHING` so existing rows won't duplicate).*

---

## 👀 Step 5: How to Monitor & Manage Data in Supabase

Once migrated, open your [Supabase Dashboard](https://supabase.com/dashboard):

### 1. Visual Table Browser (Airtable-Style)
1. Click **Table Editor** in the left sidebar.
2. Select any table to inspect live data:
   - **`users`** — see registered users, emails, roles, hashed passwords, and `google_id`.
   - **`tenants`** — see onboarded companies, ERP systems, currencies, Slack channels, and plans.
   - **`password_resets`** — monitor reset tokens, expiration timestamps, and `used` status (`0` or `1`).
   - **`audit_log`** — monitor real-time `USER_LOGIN`, `USER_REGISTERED`, `GOOGLE_SIGN_IN`, `MATCH_RUN`, and Slack overrides.
   - **`invoice_header` / `invoice_line` / `po_line` / `goods_receipt`** — inspect live 3-way match ERP data.

### 2. How to Delete a Test User to Re-Test Sign-Up
- **Option A (UI — 2 Clicks):**
  1. Go to **Table Editor** $\to$ select **`users`**.
  2. Check the checkbox next to your test email row.
  3. Click **Delete 1 row** at the top $\to$ confirm.
- **Option B (SQL Editor — Instant Reset):**
  Go to **SQL Editor** $\to$ run:
  ```sql
  DELETE FROM users WHERE email = 'your.test@gmail.com';
  ```
  *(To also clean up reset tokens for that email:)*
  ```sql
  DELETE FROM password_resets WHERE email = 'your.test@gmail.com';
  ```

### 3. Useful Monitoring Queries (SQL Editor)
```sql
-- Check recent user signups & linked companies
SELECT u.email, u.full_name, u.role, t.name AS company, t.erp_system, u.created_at
FROM users u
LEFT JOIN tenants t ON u.tenant_id = t.id
ORDER BY u.created_at DESC;

-- Monitor latest auth & matching audit events
SELECT id, timestamp, invoice_doc_number, event_type, outcome, actor
FROM audit_log
ORDER BY id DESC
LIMIT 25;

-- Check invoice status breakdown
SELECT status, COUNT(*) AS count
FROM invoice_header
GROUP BY status;
```

---

## ✅ Step 6: End-to-End Database & Auth Fault-Tolerance Test Plan

Run your backend and frontend locally to verify everything works against Supabase:

```powershell
# Terminal 1: Start Backend
cd backend
.\venv\Scripts\uvicorn main:app --reload --port 8000

# Terminal 2: Start Frontend
cd frontend
npm run dev
```

Now run through each test below:

### Test 1: Confirm Backend Is Connected to Supabase
- Open [http://localhost:8000/api/health](http://localhost:8000/api/health) in your browser.
- **Expected**:
  ```json
  {
    "status": "healthy",
    "service": "PolicyGuard AP",
    "data_source": "supabase",
    "business_date": "2026-10-09T18:00:00+05:30"
  }
  ```

### Test 2: Confirm ERP & Dashboard Parity
- Open [http://localhost:5173/app/dashboard](http://localhost:5173/app/dashboard).
- **Expected**: All **213** invoices appear immediately. Click **Run Match** on any Parked invoice, then check **Table Editor $\to$ `invoice_header` & `audit_log`** in Supabase — you will see the status update and new audit entry live in the cloud DB!

### Test 3: Sign-Up + Onboarding Persistence
1. Open [http://localhost:5173/auth](http://localhost:5173/auth) $\to$ **Create Account**.
2. Sign up with your testing email (e.g. `your.test@gmail.com`).
3. Complete all 4 steps of `/onboarding` (Full Name, Role, Company, ERP, Slack, Policy) and click **Launch Enterprise**.
4. **Verify in Supabase Table Editor**:
   - **`users`** has your row with your updated `full_name`, `role`, and non-empty `password_hash`.
   - **`tenants`** has your company name, ERP system, and Slack channel.

### Test 4: Repeated Auth Fault-Tolerance Loop (Using 1 Test Email)
1. **Unrecognized Email Redirect**:
   - Sign out (`🚪`), go to **Sign In**, enter a nonexistent email $\to$ confirms `404 USER_NOT_FOUND` automatically switches you to **Create Account**.
2. **Wrong Password Guard**:
   - On **Sign In**, enter `your.test@gmail.com` with a wrong password $\to$ confirms `401 INVALID_CREDENTIALS` error message.
3. **Forgot & Reset Password**:
   - Click **Forgot password?** $\to$ submit `your.test@gmail.com` $\to$ verify a new row appears in Supabase **`password_resets`** (`used = 0`).
   - Open the reset link, set a new password $\to$ verify `used` flips to `1` and `users.password_hash` updates in Supabase.
   - Sign in with the new password $\to$ lands directly on `/app/dashboard` (skipping onboarding).
4. **Clean Delete & Re-Test**:
   - Delete `your.test@gmail.com` from Supabase **`users`** table (2 clicks!).
   - Go back to [http://localhost:5173/auth](http://localhost:5173/auth) and click **Continue with Google** (or Create Account) using that exact same email $\to$ treated cleanly as a brand-new user and routed through `/onboarding` again!

---

## 🔒 Security Note

- **Never commit `backend/.env`** containing your real `DATABASE_URL` password to GitHub (it is already ignored in `.gitignore`).
- For production (`Render`), only set `DATABASE_URL` inside Render's encrypted **Environment Variables** tab.
