"""
ERP Client — Multi-mode data access layer for Ashvaka ERP.
Seamlessly switches between:
  1. "supabase": Supabase PostgreSQL database via DATABASE_URL (persistent, monitorable cloud DB)
  2. "local": SQLite database (data/local_erp.db) populated directly from CSVs (zero cost, offline-capable)
  3. "airtable": pyairtable live API connection

Every function returns identical Pydantic domain models.
"""

from __future__ import annotations

import logging
from typing import Optional

from pyairtable import Api

from config import (
    AIRTABLE_API_KEY,
    AIRTABLE_BASE_ID,
    ERP_DATA_SOURCE,
    AT_INVOICE_HEADER,
    AT_INVOICE_LINE,
    AT_PO_HEADER,
    AT_PO_LINE,
    AT_GOODS_RECEIPT,
    AT_MATERIAL,
    AT_UNIT_CONVERSION,
    AT_APPROVER_MATRIX,
    AT_PRIOR_INVOICE,
)
from models.schemas import (
    InvoiceHeader,
    InvoiceLine,
    POHeader,
    POLine,
    GoodsReceipt,
    Material,
    UnitConversion,
    ApproverRule,
    PriorInvoice,
    InvoiceStatus,
)
from services.db_helper import get_erp_db as _get_db, is_sql_erp_source

logger = logging.getLogger(__name__)

# ═══════════════════════════════════════════════════════════════════════════
# Airtable client (lazy singleton)
# ═══════════════════════════════════════════════════════════════════════════

_api: Optional[Api] = None


def _get_api() -> Api:
    global _api
    if _api is None:
        _api = Api(AIRTABLE_API_KEY)
    return _api


def _table(name: str):
    return _get_api().table(AIRTABLE_BASE_ID, name)


# ═══════════════════════════════════════════════════════════════════════════
# SQL Database Client (Supabase PostgreSQL or Local SQLite)
# ═══════════════════════════════════════════════════════════════════════════

import hashlib
import secrets

_tenant_tables_initialized = False


def _hash_password(password: str) -> str:
    """Generate salted SHA-256 hash."""
    salt = secrets.token_hex(16)
    hashed = hashlib.sha256((salt + password).encode("utf-8")).hexdigest()
    return f"{salt}:{hashed}"

def _verify_password(stored_hash: str, password: str) -> bool:
    """Verify password against stored salt:hash."""
    if not stored_hash or ":" not in stored_hash:
        return False
    salt, hashed = stored_hash.split(":", 1)
    return hashlib.sha256((salt + password).encode("utf-8")).hexdigest() == hashed


def init_tenant_tables():
    """Ensure tenants, users, and password_resets tables exist with all columns."""
    global _tenant_tables_initialized
    if _tenant_tables_initialized or not is_sql_erp_source():
        return
    with _get_db() as conn:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS tenants (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                industry TEXT,
                erp_system TEXT,
                currency TEXT DEFAULT 'INR',
                data_source TEXT DEFAULT 'mock',
                slack_channel TEXT DEFAULT '#supervity_proj_1',
                policy_type TEXT DEFAULT 'fin_ap_07',
                plan TEXT DEFAULT 'Starter Free',
                created_at TEXT
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                tenant_id TEXT,
                email TEXT UNIQUE NOT NULL,
                full_name TEXT,
                role TEXT DEFAULT 'ap_manager',
                created_at TEXT,
                password_hash TEXT,
                google_id TEXT,
                FOREIGN KEY(tenant_id) REFERENCES tenants(id)
            )
        """)
        conn.execute("""
            CREATE TABLE IF NOT EXISTS password_resets (
                id TEXT PRIMARY KEY,
                email TEXT NOT NULL,
                token TEXT UNIQUE NOT NULL,
                expires_at TEXT NOT NULL,
                used INTEGER DEFAULT 0,
                created_at TEXT NOT NULL
            )
        """)
        # Ensure any missing columns are added gracefully
        if conn.is_postgres:
            conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT")
            conn.execute("ALTER TABLE users ADD COLUMN IF NOT EXISTS google_id TEXT")
            conn.execute("ALTER TABLE invoice_header ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'sandbox'")
        else:
            cols = [r[1] for r in conn.execute("PRAGMA table_info(users)").fetchall()]
            if "password_hash" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN password_hash TEXT")
            if "google_id" not in cols:
                conn.execute("ALTER TABLE users ADD COLUMN google_id TEXT")
            inv_cols = [r[1] for r in conn.execute("PRAGMA table_info(invoice_header)").fetchall()]
            if "tenant_id" not in inv_cols:
                conn.execute("ALTER TABLE invoice_header ADD COLUMN tenant_id TEXT DEFAULT 'sandbox'")
        conn.commit()
    _tenant_tables_initialized = True


def get_user_by_email(email: str) -> Optional[dict]:
    """Retrieve user and linked tenant profile by email (case-insensitive)."""
    init_tenant_tables()
    if not email:
        return None
    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute("""
                SELECT u.id as user_id, u.email, u.full_name, u.role, u.password_hash, u.google_id,
                       u.created_at as user_created_at,
                       t.id as tenant_id, t.name as company_name, t.industry, t.erp_system,
                       t.currency, t.data_source, t.slack_channel, t.policy_type, t.plan
                FROM users u
                LEFT JOIN tenants t ON u.tenant_id = t.id
                WHERE LOWER(u.email) = LOWER(?)
                LIMIT 1
            """, (email.strip(),)).fetchone()
            if row:
                return dict(row)
    return None


def register_user(data: dict) -> dict:
    """Register a new user and organization tenant."""
    import uuid, datetime
    init_tenant_tables()
    email = data.get("email", "").strip().lower()
    raw_password = data.get("password", "")
    full_name = data.get("full_name") or (email.split("@")[0].replace(".", " ").title() if email else "Enterprise User")
    company_name = data.get("company_name") or f"{full_name}'s Enterprise"
    role = data.get("role", "ap_manager")
    tenant_id = data.get("tenant_id") or f"tenant_{uuid.uuid4().hex[:8]}"
    user_id = data.get("user_id") or f"user_{uuid.uuid4().hex[:8]}"
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()
    pwd_hash = _hash_password(raw_password) if raw_password else None

    if is_sql_erp_source():
        with _get_db() as conn:
            existing = conn.execute("SELECT id FROM users WHERE LOWER(email) = LOWER(?)", (email,)).fetchone()
            if existing:
                raise ValueError("An account with this email already exists.")

            conn.execute("""
                INSERT INTO tenants 
                (id, name, industry, erp_system, currency, data_source, slack_channel, policy_type, plan, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET
                    name = EXCLUDED.name,
                    industry = EXCLUDED.industry,
                    erp_system = EXCLUDED.erp_system,
                    currency = EXCLUDED.currency,
                    data_source = EXCLUDED.data_source,
                    slack_channel = EXCLUDED.slack_channel,
                    policy_type = EXCLUDED.policy_type,
                    plan = EXCLUDED.plan
            """, (
                tenant_id,
                company_name,
                data.get("industry", "Infrastructure & Heavy Manufacturing"),
                data.get("erp_system", "SAP S/4HANA"),
                data.get("currency", "INR (₹)"),
                data.get("data_source", "mock"),
                data.get("slack_channel", "#supervity_proj_1"),
                data.get("policy_type", "fin_ap_07"),
                data.get("plan", "Starter Free"),
                now_iso
            ))

            conn.execute("""
                INSERT INTO users
                (id, tenant_id, email, full_name, role, created_at, password_hash, google_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id,
                tenant_id,
                email,
                full_name,
                role,
                now_iso,
                pwd_hash,
                data.get("google_id")
            ))
            conn.commit()

    return {
        "user_id": user_id,
        "tenant_id": tenant_id,
        "email": email,
        "full_name": full_name,
        "company_name": company_name,
        "role": role,
        "plan": data.get("plan", "Starter Free"),
        "industry": data.get("industry", "Infrastructure & Heavy Manufacturing"),
        "erp_system": data.get("erp_system", "SAP S/4HANA (MM/FI)"),
        "currency": data.get("currency", "INR (₹)"),
        "data_source": data.get("data_source", "mock"),
        "slack_channel": data.get("slack_channel", "#supervity_proj_1"),
        "policy_type": data.get("policy_type", "fin_ap_07")
    }


def authenticate_user(email: str, password: str) -> tuple[bool, str, Optional[dict]]:
    """Verify user credentials. Returns (success, code, profile_dict)."""
    user = get_user_by_email(email)
    if not user:
        return False, "USER_NOT_FOUND", None

    stored_hash = user.get("password_hash")
    if not stored_hash:
        # If created without a password, assign password on first sign-in
        if password:
            with _get_db() as conn:
                new_hash = _hash_password(password)
                conn.execute("UPDATE users SET password_hash = ? WHERE LOWER(email) = LOWER(?)", (new_hash, email.strip()))
                conn.commit()
            stored_hash = new_hash
            user["password_hash"] = stored_hash
        else:
            return False, "INVALID_CREDENTIALS", None

    if not _verify_password(stored_hash, password):
        return False, "INVALID_CREDENTIALS", None

    user.pop("password_hash", None)
    return True, "SUCCESS", user


def authenticate_google_user(email: str, full_name: str, google_id: str) -> tuple[bool, bool, dict]:
    """Authenticate or register Google user. Returns (success, is_new, profile_dict)."""
    import uuid, datetime
    init_tenant_tables()
    email = email.strip().lower()
    user = get_user_by_email(email)
    if user:
        if not user.get("google_id") and google_id:
            with _get_db() as conn:
                conn.execute("UPDATE users SET google_id = ? WHERE LOWER(email) = LOWER(?)", (google_id, email))
                conn.commit()
        user.pop("password_hash", None)
        return True, False, user

    company_name = f"{full_name.split()[0]}'s Enterprise" if full_name else "My Enterprise Corp"
    tenant_id = f"tenant_{uuid.uuid4().hex[:8]}"
    user_id = f"user_{uuid.uuid4().hex[:8]}"
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    if is_sql_erp_source():
        with _get_db() as conn:
            conn.execute("""
                INSERT INTO tenants 
                (id, name, industry, erp_system, currency, data_source, slack_channel, policy_type, plan, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                tenant_id,
                company_name,
                "Infrastructure & Heavy Manufacturing",
                "SAP S/4HANA",
                "INR (₹)",
                "mock",
                "#supervity_proj_1",
                "fin_ap_07",
                "Starter Free",
                now_iso
            ))

            conn.execute("""
                INSERT INTO users
                (id, tenant_id, email, full_name, role, created_at, password_hash, google_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                user_id,
                tenant_id,
                email,
                full_name,
                "ap_manager",
                now_iso,
                None,
                google_id
            ))
            conn.commit()

    new_profile = {
        "user_id": user_id,
        "tenant_id": tenant_id,
        "email": email,
        "full_name": full_name,
        "company_name": company_name,
        "role": "ap_manager",
        "plan": "Starter Free",
        "industry": "Infrastructure & Heavy Manufacturing",
        "erp_system": "SAP S/4HANA (MM/FI)",
        "currency": "INR (₹)",
        "data_source": "mock",
        "slack_channel": "#supervity_proj_1",
        "policy_type": "fin_ap_07"
    }
    return True, True, new_profile


def create_password_reset(email: str) -> Optional[dict]:
    """Generate a password reset token for a registered user with a 1-hour expiration."""
    import uuid, datetime
    init_tenant_tables()
    user = get_user_by_email(email)
    if not user:
        return None

    token = secrets.token_urlsafe(32)
    reset_id = f"reset_{uuid.uuid4().hex[:8]}"
    now = datetime.datetime.now(datetime.timezone.utc)
    expires_at = (now + datetime.timedelta(hours=1)).isoformat()
    now_iso = now.isoformat()

    if is_sql_erp_source():
        with _get_db() as conn:
            conn.execute("""
                INSERT INTO password_resets (id, email, token, expires_at, used, created_at)
                VALUES (?, ?, ?, ?, 0, ?)
            """, (reset_id, email.strip().lower(), token, expires_at, now_iso))
            conn.commit()

    return {
        "reset_id": reset_id,
        "email": email.strip().lower(),
        "token": token,
        "expires_at": expires_at,
        "full_name": user.get("full_name") or user.get("email", "").split("@")[0]
    }


def reset_password_with_token(token: str, new_password: str) -> tuple[bool, str]:
    """Validate reset token and update user password."""
    import datetime
    init_tenant_tables()
    if not token or not new_password:
        return False, "INVALID_INPUT"

    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute("""
                SELECT * FROM password_resets WHERE token = ? AND used = 0
            """, (token.strip(),)).fetchone()

            if not row:
                return False, "TOKEN_NOT_FOUND_OR_USED"

            reset_data = dict(row)
            expires_at = datetime.datetime.fromisoformat(reset_data["expires_at"])
            now = datetime.datetime.now(datetime.timezone.utc)
            if now > expires_at:
                return False, "TOKEN_EXPIRED"

            email = reset_data["email"]
            new_hash = _hash_password(new_password)

            conn.execute("""
                UPDATE users SET password_hash = ? WHERE LOWER(email) = LOWER(?)
            """, (new_hash, email))

            conn.execute("""
                UPDATE password_resets SET used = 1 WHERE token = ?
            """, (token.strip(),))

            conn.commit()
            return True, "SUCCESS"

    return False, "DB_ERROR"


def save_tenant_and_user(data: dict) -> dict:
    """Store or update tenant and user profile without wiping auth credentials."""
    import uuid, datetime
    init_tenant_tables()
    company_name = data.get("company_name") or "My Enterprise Corp"
    email = (data.get("email") or f"admin@{company_name.lower().replace(' ', '')}.com").strip().lower()
    full_name = data.get("full_name") or "Enterprise User"
    role = data.get("role") or "ap_manager"
    now_iso = datetime.datetime.now(datetime.timezone.utc).isoformat()

    existing_user = get_user_by_email(email)
    tenant_id = data.get("tenant_id") or (existing_user.get("tenant_id") if existing_user else None) or f"tenant_{uuid.uuid4().hex[:8]}"
    user_id = data.get("user_id") or (existing_user.get("user_id") if existing_user else None) or f"user_{uuid.uuid4().hex[:8]}"

    if is_sql_erp_source():
        with _get_db() as conn:
            conn.execute("""
                INSERT INTO tenants 
                (id, name, industry, erp_system, currency, data_source, slack_channel, policy_type, plan, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (id) DO UPDATE SET
                    name = EXCLUDED.name,
                    industry = EXCLUDED.industry,
                    erp_system = EXCLUDED.erp_system,
                    currency = EXCLUDED.currency,
                    data_source = EXCLUDED.data_source,
                    slack_channel = EXCLUDED.slack_channel,
                    policy_type = EXCLUDED.policy_type,
                    plan = EXCLUDED.plan
            """, (
                tenant_id,
                company_name,
                data.get("industry", "Infrastructure & Heavy Manufacturing"),
                data.get("erp_system", "SAP S/4HANA"),
                data.get("currency", "INR (₹)"),
                data.get("data_source", "mock"),
                data.get("slack_channel", "#supervity_proj_1"),
                data.get("policy_type", "fin_ap_07"),
                data.get("plan", "Starter Free"),
                now_iso
            ))

            if existing_user:
                conn.execute("""
                    UPDATE users
                    SET tenant_id = ?, full_name = ?, role = ?
                    WHERE LOWER(email) = LOWER(?)
                """, (tenant_id, full_name, role, email))
            else:
                conn.execute("""
                    INSERT INTO users
                    (id, tenant_id, email, full_name, role, created_at)
                    VALUES (?, ?, ?, ?, ?, ?)
                """, (
                    user_id,
                    tenant_id,
                    email,
                    full_name,
                    role,
                    now_iso
                ))
            conn.commit()

    return {
        "tenant_id": tenant_id,
        "company_name": company_name,
        "user_id": user_id,
        "email": email,
        "full_name": full_name,
        "role": role,
        "industry": data.get("industry", "Infrastructure & Heavy Manufacturing"),
        "erp_system": data.get("erp_system", "SAP S/4HANA (MM/FI)"),
        "currency": data.get("currency", "INR (₹)"),
        "data_source": data.get("data_source", "mock"),
        "slack_channel": data.get("slack_channel", "#supervity_proj_1"),
        "policy_type": data.get("policy_type", "fin_ap_07"),
        "plan": data.get("plan", "Starter Free")
    }


def get_current_tenant() -> dict:
    """Retrieve active tenant profile or sensible fallback."""
    init_tenant_tables()
    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute("SELECT * FROM tenants ORDER BY created_at DESC LIMIT 1").fetchone()
            if row:
                res = dict(row)
                res.setdefault("company_name", res.get("name"))
                return res
    return {
        "id": "default_tenant",
        "name": "Ashvaka Industries Group",
        "industry": "Infrastructure & Heavy Manufacturing",
        "erp_system": "SAP S/4HANA",
        "currency": "INR (₹)",
        "plan": "Starter Free"
    }


# ═══════════════════════════════════════════════════════════════════════════
# Helpers
# ═══════════════════════════════════════════════════════════════════════════

def _safe_float(val, default: float = 0.0) -> float:
    if val is None or val == "":
        return default
    if isinstance(val, (int, float)):
        return float(val)
    cleaned = str(val).replace(",", "").replace(" ", "").strip()
    try:
        return float(cleaned)
    except ValueError:
        return default


def _safe_int(val, default: int = 0) -> int:
    if val is None or val == "":
        return default
    try:
        return int(float(str(val).replace(",", "").strip()))
    except (ValueError, TypeError):
        return default


def _safe_str(val, default: str = "") -> str:
    if val is None:
        return default
    return str(val).strip()


# ═══════════════════════════════════════════════════════════════════════════
# Invoice Header
# ═══════════════════════════════════════════════════════════════════════════

def get_invoice_header(invoice_doc_number: str) -> Optional[InvoiceHeader]:
    """Fetch a single invoice header by its document number."""
    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute(
                "SELECT * FROM invoice_header WHERE invoice_doc_number = ?",
                (str(invoice_doc_number),),
            ).fetchone()
            if not row:
                return None
            f = dict(row)
            return InvoiceHeader(
                record_id=f.get("record_id", f"rec_{invoice_doc_number}"),
                invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
                company_code=_safe_str(f.get("company_code")),
                vendor_id=_safe_str(f.get("vendor_id")),
                vendor_name=_safe_str(f.get("vendor_name")),
                vendor_gstin=_safe_str(f.get("vendor_gstin")),
                vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
                invoice_date=_safe_str(f.get("invoice_date")),
                posting_date=_safe_str(f.get("posting_date")),
                parked_at=_safe_str(f.get("parked_at")),
                parked_by=_safe_str(f.get("parked_by")),
                po_numbers_quoted=_safe_str(f.get("po_numbers_quoted")),
                currency=_safe_str(f.get("currency"), "INR"),
                gross_amount=_safe_str(f.get("gross_amount")),
                gst_amount=_safe_float(f.get("gst_amount")),
                status=_safe_str(f.get("status"), "Parked"),
                invoice_pdf_path=_safe_str(f.get("invoice_pdf_path")),
            )
    else:
        records = _table(AT_INVOICE_HEADER).all(
            formula=f"{{invoice_doc_number}}='{invoice_doc_number}'"
        )
        if not records:
            return None
        r = records[0]
        f = r["fields"]
        return InvoiceHeader(
            record_id=r["id"],
            invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
            fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
            company_code=_safe_str(f.get("company_code")),
            vendor_id=_safe_str(f.get("vendor_id")),
            vendor_name=_safe_str(f.get("vendor_name")),
            vendor_gstin=_safe_str(f.get("vendor_gstin")),
            vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
            invoice_date=_safe_str(f.get("invoice_date")),
            posting_date=_safe_str(f.get("posting_date")),
            parked_at=_safe_str(f.get("parked_at")),
            parked_by=_safe_str(f.get("parked_by")),
            po_numbers_quoted=_safe_str(f.get("po_numbers_quoted")),
            currency=_safe_str(f.get("currency"), "INR"),
            gross_amount=_safe_str(f.get("gross_amount")),
            gst_amount=_safe_float(f.get("gst_amount")),
            status=_safe_str(f.get("status"), "Parked"),
            invoice_pdf_path=_safe_str(f.get("invoice_pdf_path")),
        )


def _tenant_where_clause(tenant_id: Optional[str]) -> tuple[str, list]:
    """Build SQL WHERE condition for tenant isolation."""
    if not tenant_id:
        return "", []
    if tenant_id == "sandbox":
        return "(tenant_id = 'sandbox' OR tenant_id IS NULL)", []
    return "tenant_id = ?", [tenant_id]


def get_all_invoices(status: Optional[str] = None, tenant_id: Optional[str] = None) -> list[InvoiceHeader]:
    """Fetch all invoices, optionally filtered by status and tenant_id."""
    init_tenant_tables()
    if is_sql_erp_source():
        with _get_db() as conn:
            clauses: list[str] = []
            params: list = []
            if status:
                clauses.append("lower(status) = lower(?)")
                params.append(status)
            t_clause, t_params = _tenant_where_clause(tenant_id)
            if t_clause:
                clauses.append(t_clause)
                params.extend(t_params)

            sql = "SELECT * FROM invoice_header"
            if clauses:
                sql += " WHERE " + " AND ".join(clauses)

            rows = conn.execute(sql, tuple(params)).fetchall()

            results = []
            for r in rows:
                f = dict(r)
                results.append(InvoiceHeader(
                    record_id=f.get("record_id", f"rec_{f.get('invoice_doc_number')}"),
                    invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                    fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
                    company_code=_safe_str(f.get("company_code")),
                    vendor_id=_safe_str(f.get("vendor_id")),
                    vendor_name=_safe_str(f.get("vendor_name")),
                    vendor_gstin=_safe_str(f.get("vendor_gstin")),
                    vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
                    invoice_date=_safe_str(f.get("invoice_date")),
                    posting_date=_safe_str(f.get("posting_date")),
                    parked_at=_safe_str(f.get("parked_at")),
                    parked_by=_safe_str(f.get("parked_by")),
                    po_numbers_quoted=_safe_str(f.get("po_numbers_quoted")),
                    currency=_safe_str(f.get("currency"), "INR"),
                    gross_amount=_safe_str(f.get("gross_amount")),
                    gst_amount=_safe_float(f.get("gst_amount")),
                    status=_safe_str(f.get("status"), "Parked"),
                    invoice_pdf_path=_safe_str(f.get("invoice_pdf_path")),
                ))
            return results
    else:
        formula = f"{{status}}='{status}'" if status else None
        records = _table(AT_INVOICE_HEADER).all(formula=formula) if formula else _table(AT_INVOICE_HEADER).all()
        results = []
        for r in records:
            f = r["fields"]
            results.append(InvoiceHeader(
                record_id=r["id"],
                invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
                company_code=_safe_str(f.get("company_code")),
                vendor_id=_safe_str(f.get("vendor_id")),
                vendor_name=_safe_str(f.get("vendor_name")),
                vendor_gstin=_safe_str(f.get("vendor_gstin")),
                vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
                invoice_date=_safe_str(f.get("invoice_date")),
                posting_date=_safe_str(f.get("posting_date")),
                parked_at=_safe_str(f.get("parked_at")),
                parked_by=_safe_str(f.get("parked_by")),
                po_numbers_quoted=_safe_str(f.get("po_numbers_quoted")),
                currency=_safe_str(f.get("currency"), "INR"),
                gross_amount=_safe_str(f.get("gross_amount")),
                gst_amount=_safe_float(f.get("gst_amount")),
                status=_safe_str(f.get("status"), "Parked"),
                invoice_pdf_path=_safe_str(f.get("invoice_pdf_path")),
            ))
        return results


def get_all_parked_invoices(tenant_id: Optional[str] = None) -> list[InvoiceHeader]:
    return get_all_invoices(status="Parked", tenant_id=tenant_id)


def get_invoice_tenant_id(invoice_doc_number: str) -> str:
    """Return the tenant_id associated with an invoice document, defaulting to 'sandbox'."""
    init_tenant_tables()
    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute(
                "SELECT tenant_id FROM invoice_header WHERE invoice_doc_number = ? LIMIT 1",
                (str(invoice_doc_number),),
            ).fetchone()
            if row and dict(row).get("tenant_id"):
                return str(dict(row)["tenant_id"])
    return "sandbox"


def create_tenant_invoice_from_pdf(
    extracted: dict,
    pdf_filename: str,
    tenant_id: str,
    status: str = "Parked",
) -> str:
    """Persist a PDF-extracted invoice into invoice_header and invoice_line for a specific tenant."""
    import uuid, datetime
    init_tenant_tables()
    hdr = extracted.get("header", {}) or {}
    lines = extracted.get("lines", []) or []

    doc_num = f"PDF-{uuid.uuid4().hex[:8].upper()}"
    record_id = f"rec_{doc_num}"
    now_date = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")

    vendor_name = _safe_str(hdr.get("vendor_name"), "Uploaded Vendor")
    vendor_inv = _safe_str(hdr.get("vendor_invoice_number"), doc_num)
    po_num = _safe_str(hdr.get("po_number"), "")
    currency = _safe_str(hdr.get("currency"), "INR")
    gross_amount = _safe_str(hdr.get("gross_amount") or hdr.get("total_amount"), "0")
    gst_amount = _safe_str(hdr.get("gst_amount"), "0")
    inv_date = _safe_str(hdr.get("invoice_date"), now_date)

    if is_sql_erp_source():
        with _get_db() as conn:
            resolved_vendor_id = _safe_str(hdr.get("vendor_id"), "")
            if not resolved_vendor_id and po_num:
                po_row = conn.execute(
                    "SELECT vendor_id FROM po_header WHERE po_number = ? LIMIT 1",
                    (po_num,),
                ).fetchone()
                if po_row and dict(po_row).get("vendor_id"):
                    resolved_vendor_id = str(dict(po_row)["vendor_id"])
            if not resolved_vendor_id:
                resolved_vendor_id = "V-PDF"

            conn.execute(
                """
                INSERT INTO invoice_header
                (record_id, invoice_doc_number, fiscal_year, company_code, vendor_id, vendor_name,
                 vendor_gstin, vendor_invoice_number, invoice_date, posting_date, parked_at, parked_by,
                 po_numbers_quoted, currency, gross_amount, gst_amount, status, invoice_pdf_path, tenant_id)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record_id, doc_num, "2026", "1000", resolved_vendor_id,
                    vendor_name, _safe_str(hdr.get("vendor_gstin"), ""), vendor_inv,
                    inv_date, now_date, now_date, "pdf_ingestion", po_num,
                    currency, gross_amount, gst_amount, status, pdf_filename, tenant_id,
                ),
            )
            for idx, ln in enumerate(lines, start=1):
                line_rec_id = f"rec_{doc_num}_L{idx}"
                line_po = _safe_str(ln.get("po_number") or po_num, "")
                line_po_item = _safe_str(ln.get("po_item") or "10", "10")
                line_mat_id = _safe_str(ln.get("material_id"), "")
                if not line_mat_id and line_po and line_po_item.isdigit():
                    pl_row = conn.execute(
                        "SELECT material_id FROM po_line WHERE po_number = ? AND CAST(po_item AS INTEGER) = ? LIMIT 1",
                        (line_po, int(line_po_item)),
                    ).fetchone()
                    if pl_row and dict(pl_row).get("material_id"):
                        line_mat_id = str(dict(pl_row)["material_id"])

                raw_qty = ln.get("quantity")
                if raw_qty is None:
                    raw_qty = ln.get("qty") if ln.get("qty") is not None else ln.get("billed_qty")

                raw_desc = ln.get("material_description") or ln.get("description") or ln.get("item_text")
                raw_net = ln.get("line_net_amount") if ln.get("line_net_amount") is not None else ln.get("net_amount")

                conn.execute(
                    """
                    INSERT INTO invoice_line
                    (record_id, invoice_doc_number, invoice_line_number, po_number, po_item_quoted,
                     material_id, item_text, hsn_sac_code, billed_qty, billed_unit, unit_price,
                     line_net_amount, gst_rate_pct, gst_amount)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        line_rec_id, doc_num, str(ln.get("line_number") or idx),
                        line_po,
                        line_po_item,
                        line_mat_id,
                        _safe_str(raw_desc, "PDF Line Item"),
                        _safe_str(ln.get("hsn_sac_code"), ""),
                        _safe_str(raw_qty, "1"),
                        _safe_str(ln.get("unit") or ln.get("billed_unit"), "EA"),
                        _safe_str(ln.get("unit_price"), "0"),
                        _safe_str(raw_net, "0"),
                        _safe_str(ln.get("gst_rate_pct"), "18"),
                        _safe_str(ln.get("gst_amount"), "0"),
                    ),
                )
            conn.commit()
    return doc_num


def update_invoice_status(record_id: str, status: InvoiceStatus) -> None:
    """Update the status of an invoice_header record."""
    if is_sql_erp_source():
        with _get_db() as conn:
            conn.execute(
                "UPDATE invoice_header SET status = ? WHERE record_id = ? OR invoice_doc_number = ?",
                (status.value, record_id, record_id),
            )
            conn.commit()
            logger.info(f"[LOCAL ERP] Updated invoice {record_id} status to {status.value}")
    else:
        _table(AT_INVOICE_HEADER).update(record_id, {"status": status.value})
        logger.info(f"[AIRTABLE] Updated invoice {record_id} status to {status.value}")


def reset_all_invoices(status: InvoiceStatus = InvoiceStatus.PARKED, tenant_id: Optional[str] = None) -> int:
    """Reset status of invoice_header records back to Parked (scoped to tenant_id if provided)."""
    init_tenant_tables()
    if is_sql_erp_source():
        with _get_db() as conn:
            t_clause, t_params = _tenant_where_clause(tenant_id)
            sql = "UPDATE invoice_header SET status = ?"
            params = [status.value]
            if t_clause:
                sql += f" WHERE {t_clause}"
                params.extend(t_params)
            cursor = conn.execute(sql, tuple(params))
            count = cursor.rowcount
            conn.commit()
            logger.info(f"[SQL ERP] Reset {count} invoices (tenant={tenant_id or 'all'}) to {status.value}")
            return count
    else:
        records = _table(AT_INVOICE_HEADER).all()
        for r in records:
            _table(AT_INVOICE_HEADER).update(r["id"], {"status": status.value})
        return len(records)


# ═══════════════════════════════════════════════════════════════════════════
# Invoice Lines
# ═══════════════════════════════════════════════════════════════════════════

def get_invoice_lines(invoice_doc_number: str) -> list[InvoiceLine]:
    """Fetch all lines for a given invoice document number."""
    if is_sql_erp_source():
        with _get_db() as conn:
            rows = conn.execute(
                "SELECT * FROM invoice_line WHERE invoice_doc_number = ? ORDER BY CAST(invoice_line_number AS INTEGER)",
                (str(invoice_doc_number),),
            ).fetchall()
            lines = []
            for r in rows:
                f = dict(r)
                lines.append(InvoiceLine(
                    record_id=f.get("record_id", ""),
                    invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                    invoice_line_number=_safe_int(f.get("invoice_line_number"), 1),
                    po_number=_safe_str(f.get("po_number")),
                    po_item_quoted=_safe_str(f.get("po_item_quoted")),
                    material_id=_safe_str(f.get("material_id")),
                    item_text=_safe_str(f.get("item_text")),
                    hsn_sac_code=_safe_str(f.get("hsn_sac_code")),
                    billed_qty=_safe_float(f.get("billed_qty")),
                    billed_unit=_safe_str(f.get("billed_unit")),
                    unit_price=_safe_float(f.get("unit_price")),
                    line_net_amount=_safe_float(f.get("line_net_amount")),
                    gst_rate_pct=_safe_float(f.get("gst_rate_pct")),
                    gst_amount=_safe_float(f.get("gst_amount")),
                ))
            return lines
    else:
        records = _table(AT_INVOICE_LINE).all(
            formula=f"{{invoice_doc_number}}='{invoice_doc_number}'"
        )
        lines = []
        for r in records:
            f = r["fields"]
            lines.append(InvoiceLine(
                record_id=r["id"],
                invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                invoice_line_number=_safe_int(f.get("invoice_line_number"), 1),
                po_number=_safe_str(f.get("po_number")),
                po_item_quoted=_safe_str(f.get("po_item_quoted")),
                material_id=_safe_str(f.get("material_id")),
                item_text=_safe_str(f.get("item_text")),
                hsn_sac_code=_safe_str(f.get("hsn_sac_code")),
                billed_qty=_safe_float(f.get("billed_qty")),
                billed_unit=_safe_str(f.get("billed_unit")),
                unit_price=_safe_float(f.get("unit_price")),
                line_net_amount=_safe_float(f.get("line_net_amount")),
                gst_rate_pct=_safe_float(f.get("gst_rate_pct")),
                gst_amount=_safe_float(f.get("gst_amount")),
            ))
        lines.sort(key=lambda x: x.invoice_line_number)
        return lines


# ═══════════════════════════════════════════════════════════════════════════
# PO Header
# ═══════════════════════════════════════════════════════════════════════════

def get_po_header(po_number: str) -> Optional[POHeader]:
    """Fetch a PO header by its number."""
    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute(
                "SELECT * FROM po_header WHERE po_number = ?",
                (str(po_number),),
            ).fetchone()
            if not row:
                return None
            f = dict(row)
            return POHeader(
                record_id=f.get("record_id", ""),
                po_number=_safe_str(f.get("po_number")),
                company_code=_safe_str(f.get("company_code")),
                po_type=_safe_str(f.get("po_type")),
                vendor_id=_safe_str(f.get("vendor_id")),
                vendor_name=_safe_str(f.get("vendor_name")),
                purchasing_org=_safe_str(f.get("purchasing_org")),
                buyer_group=_safe_str(f.get("buyer_group")),
                po_date=_safe_str(f.get("po_date")),
                currency=_safe_str(f.get("currency"), "INR"),
                po_net_value=_safe_float(f.get("po_net_value")),
                payment_terms=_safe_str(f.get("payment_terms")),
                line_count=_safe_int(f.get("line_count")),
            )
    else:
        records = _table(AT_PO_HEADER).all(
            formula=f"{{po_number}}='{po_number}'"
        )
        if not records:
            return None
        r = records[0]
        f = r["fields"]
        return POHeader(
            record_id=r["id"],
            po_number=_safe_str(f.get("po_number")),
            company_code=_safe_str(f.get("company_code")),
            po_type=_safe_str(f.get("po_type")),
            vendor_id=_safe_str(f.get("vendor_id")),
            vendor_name=_safe_str(f.get("vendor_name")),
            purchasing_org=_safe_str(f.get("purchasing_org")),
            buyer_group=_safe_str(f.get("buyer_group")),
            po_date=_safe_str(f.get("po_date")),
            currency=_safe_str(f.get("currency"), "INR"),
            po_net_value=_safe_float(f.get("po_net_value")),
            payment_terms=_safe_str(f.get("payment_terms")),
            line_count=_safe_int(f.get("line_count")),
        )


# ═══════════════════════════════════════════════════════════════════════════
# PO Lines
# ═══════════════════════════════════════════════════════════════════════════

def get_po_line(po_number: str, po_item: int) -> Optional[POLine]:
    """Fetch a single PO line."""
    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute(
                "SELECT * FROM po_line WHERE po_number = ? AND CAST(po_item AS INTEGER) = ?",
                (str(po_number), int(po_item)),
            ).fetchone()
            if not row:
                return None
            return _parse_po_line_dict(dict(row))
    else:
        records = _table(AT_PO_LINE).all(
            formula=f"AND({{po_number}}='{po_number}', {{po_item}}={po_item})"
        )
        if not records:
            return None
        return _parse_po_line(records[0])


def get_po_lines_for_po(po_number: str) -> list[POLine]:
    """Fetch all lines for a PO."""
    if is_sql_erp_source():
        with _get_db() as conn:
            rows = conn.execute(
                "SELECT * FROM po_line WHERE po_number = ?",
                (str(po_number),),
            ).fetchall()
            return [_parse_po_line_dict(dict(r)) for r in rows]
    else:
        records = _table(AT_PO_LINE).all(
            formula=f"{{po_number}}='{po_number}'"
        )
        return [_parse_po_line(r) for r in records]


def _parse_po_line(r: dict) -> POLine:
    f = r["fields"]
    return POLine(
        record_id=r["id"],
        po_number=_safe_str(f.get("po_number")),
        po_item=_safe_int(f.get("po_item")),
        material_id=_safe_str(f.get("material_id")),
        item_text=_safe_str(f.get("item_text")),
        material_group=_safe_str(f.get("material_group")),
        plant_code=_safe_str(f.get("plant_code")),
        account_assignment=_safe_str(f.get("account_assignment")),
        item_category=_safe_str(f.get("item_category")),
        ordered_qty=_safe_float(f.get("ordered_qty")),
        order_unit=_safe_str(f.get("order_unit")),
        net_price=_safe_float(f.get("net_price")),
        price_unit=_safe_int(f.get("price_unit"), 1),
        line_net_value=_safe_float(f.get("line_net_value")),
        over_delivery_tolerance_pct=_safe_float(f.get("over_delivery_tolerance_pct")),
        delivery_completed_flag=_safe_str(f.get("delivery_completed_flag")),
        final_invoice_flag=_safe_str(f.get("final_invoice_flag")),
        deletion_flag=_safe_str(f.get("deletion_flag")),
        line_status=_safe_str(f.get("line_status")),
        delivery_date=_safe_str(f.get("delivery_date")),
        buyer_note=_safe_str(f.get("buyer_note")),
    )


def _parse_po_line_dict(f: dict) -> POLine:
    return POLine(
        record_id=f.get("record_id", ""),
        po_number=_safe_str(f.get("po_number")),
        po_item=_safe_int(f.get("po_item")),
        material_id=_safe_str(f.get("material_id")),
        item_text=_safe_str(f.get("item_text")),
        material_group=_safe_str(f.get("material_group")),
        plant_code=_safe_str(f.get("plant_code")),
        account_assignment=_safe_str(f.get("account_assignment")),
        item_category=_safe_str(f.get("item_category")),
        ordered_qty=_safe_float(f.get("ordered_qty")),
        order_unit=_safe_str(f.get("order_unit")),
        net_price=_safe_float(f.get("net_price")),
        price_unit=_safe_int(f.get("price_unit"), 1),
        line_net_value=_safe_float(f.get("line_net_value")),
        over_delivery_tolerance_pct=_safe_float(f.get("over_delivery_tolerance_pct")),
        delivery_completed_flag=_safe_str(f.get("delivery_completed_flag")),
        final_invoice_flag=_safe_str(f.get("final_invoice_flag")),
        deletion_flag=_safe_str(f.get("deletion_flag")),
        line_status=_safe_str(f.get("line_status")),
        delivery_date=_safe_str(f.get("delivery_date")),
        buyer_note=_safe_str(f.get("buyer_note")),
    )


# ═══════════════════════════════════════════════════════════════════════════
# Goods Receipts
# ═══════════════════════════════════════════════════════════════════════════

def get_goods_receipts(po_number: str, po_item: int) -> list[GoodsReceipt]:
    """Fetch all goods receipt rows for a specific PO line."""
    if is_sql_erp_source():
        with _get_db() as conn:
            rows = conn.execute(
                "SELECT * FROM goods_receipt WHERE po_number = ? AND CAST(po_item AS INTEGER) = ?",
                (str(po_number), int(po_item)),
            ).fetchall()
            receipts = []
            for r in rows:
                f = dict(r)
                receipts.append(GoodsReceipt(
                    record_id=f.get("record_id", ""),
                    receipt_doc_number=_safe_str(f.get("receipt_doc_number")),
                    receipt_doc_year=_safe_int(f.get("receipt_doc_year"), 2026),
                    receipt_doc_line=_safe_int(f.get("receipt_doc_line"), 1),
                    movement_type=_safe_int(f.get("movement_type")),
                    posting_date=_safe_str(f.get("posting_date")),
                    po_number=_safe_str(f.get("po_number")),
                    po_item=_safe_int(f.get("po_item")),
                    material_id=_safe_str(f.get("material_id")),
                    plant_code=_safe_str(f.get("plant_code")),
                    vendor_id=_safe_str(f.get("vendor_id")),
                    qty_entered=_safe_float(f.get("qty_entered")),
                    qty_unit_entered=_safe_str(f.get("qty_unit_entered")),
                    original_receipt_doc=_safe_str(f.get("original_receipt_doc")),
                    original_receipt_line=_safe_str(f.get("original_receipt_line")),
                    delivery_note_ref=_safe_str(f.get("delivery_note_ref")),
                    weighbridge_slip=_safe_str(f.get("weighbridge_slip")),
                    vehicle_number=_safe_str(f.get("vehicle_number")),
                    remark=_safe_str(f.get("remark")),
                ))
            return receipts
    else:
        records = _table(AT_GOODS_RECEIPT).all(
            formula=f"AND({{po_number}}='{po_number}', {{po_item}}={po_item})"
        )
        receipts = []
        for r in records:
            f = r["fields"]
            receipts.append(GoodsReceipt(
                record_id=r["id"],
                receipt_doc_number=_safe_str(f.get("receipt_doc_number")),
                receipt_doc_year=_safe_int(f.get("receipt_doc_year"), 2026),
                receipt_doc_line=_safe_int(f.get("receipt_doc_line"), 1),
                movement_type=_safe_int(f.get("movement_type")),
                posting_date=_safe_str(f.get("posting_date")),
                po_number=_safe_str(f.get("po_number")),
                po_item=_safe_int(f.get("po_item")),
                material_id=_safe_str(f.get("material_id")),
                plant_code=_safe_str(f.get("plant_code")),
                vendor_id=_safe_str(f.get("vendor_id")),
                qty_entered=_safe_float(f.get("qty_entered")),
                qty_unit_entered=_safe_str(f.get("qty_unit_entered")),
                original_receipt_doc=_safe_str(f.get("original_receipt_doc")),
                original_receipt_line=_safe_str(f.get("original_receipt_line")),
                delivery_note_ref=_safe_str(f.get("delivery_note_ref")),
                weighbridge_slip=_safe_str(f.get("weighbridge_slip")),
                vehicle_number=_safe_str(f.get("vehicle_number")),
                remark=_safe_str(f.get("remark")),
            ))
        return receipts


# ═══════════════════════════════════════════════════════════════════════════
# Material
# ═══════════════════════════════════════════════════════════════════════════

def get_material(material_id: str) -> Optional[Material]:
    """Fetch material master data."""
    if is_sql_erp_source():
        with _get_db() as conn:
            row = conn.execute(
                "SELECT * FROM material WHERE material_id = ?",
                (str(material_id),),
            ).fetchone()
            if not row:
                return None
            f = dict(row)
            return Material(
                record_id=f.get("record_id", ""),
                material_id=_safe_str(f.get("material_id")),
                description=_safe_str(f.get("description")),
                material_type=_safe_str(f.get("material_type")),
                material_group=_safe_str(f.get("material_group")),
                material_group_text=_safe_str(f.get("material_group_text")),
                base_unit=_safe_str(f.get("base_unit")),
                usual_order_unit=_safe_str(f.get("usual_order_unit")),
                category=_safe_str(f.get("category")),
                hsn_sac_code=_safe_str(f.get("hsn_sac_code")),
                gst_rate_pct=_safe_float(f.get("gst_rate_pct")),
            )
    else:
        records = _table(AT_MATERIAL).all(
            formula=f"{{material_id}}='{material_id}'"
        )
        if not records:
            return None
        r = records[0]
        f = r["fields"]
        return Material(
            record_id=r["id"],
            material_id=_safe_str(f.get("material_id")),
            description=_safe_str(f.get("description")),
            material_type=_safe_str(f.get("material_type")),
            material_group=_safe_str(f.get("material_group")),
            material_group_text=_safe_str(f.get("material_group_text")),
            base_unit=_safe_str(f.get("base_unit")),
            usual_order_unit=_safe_str(f.get("usual_order_unit")),
            category=_safe_str(f.get("category")),
            hsn_sac_code=_safe_str(f.get("hsn_sac_code")),
            gst_rate_pct=_safe_float(f.get("gst_rate_pct")),
        )


# ═══════════════════════════════════════════════════════════════════════════
# Unit Conversion
# ═══════════════════════════════════════════════════════════════════════════

def get_unit_conversions(material_id: str) -> list[UnitConversion]:
    """Fetch all unit conversion rows for a material."""
    if is_sql_erp_source():
        with _get_db() as conn:
            rows = conn.execute(
                "SELECT * FROM unit_conversion WHERE material_id = ?",
                (str(material_id),),
            ).fetchall()
            conversions = []
            for r in rows:
                f = dict(r)
                conversions.append(UnitConversion(
                    record_id=f.get("record_id", ""),
                    material_id=_safe_str(f.get("material_id")),
                    description=_safe_str(f.get("description")),
                    alternative_unit=_safe_str(f.get("alternative_unit")),
                    base_units=_safe_float(f.get("base_units")),
                    alternative_units=_safe_float(f.get("alternative_units"), 1.0),
                    base_unit=_safe_str(f.get("base_unit")),
                    reads_as=_safe_str(f.get("reads_as")),
                ))
            return conversions
    else:
        records = _table(AT_UNIT_CONVERSION).all(
            formula=f"{{material_id}}='{material_id}'"
        )
        conversions = []
        for r in records:
            f = r["fields"]
            conversions.append(UnitConversion(
                record_id=r["id"],
                material_id=_safe_str(f.get("material_id")),
                description=_safe_str(f.get("description")),
                alternative_unit=_safe_str(f.get("alternative_unit")),
                base_units=_safe_float(f.get("base_units")),
                alternative_units=_safe_float(f.get("alternative_units"), 1.0),
                base_unit=_safe_str(f.get("base_unit")),
                reads_as=_safe_str(f.get("reads_as")),
            ))
        return conversions


# ═══════════════════════════════════════════════════════════════════════════
# Approver Matrix
# ═══════════════════════════════════════════════════════════════════════════

def get_approver_matrix() -> list[ApproverRule]:
    """Fetch the full approver matrix."""
    if is_sql_erp_source():
        with _get_db() as conn:
            rows = conn.execute("SELECT * FROM approver_matrix").fetchall()
            rules = []
            for r in rows:
                f = dict(r)
                rules.append(ApproverRule(
                    record_id=f.get("record_id", ""),
                    rule_id=_safe_str(f.get("rule_id")),
                    trigger=_safe_str(f.get("trigger")),
                    value_band=_safe_str(f.get("value_band")),
                    categories=_safe_str(f.get("categories")),
                    plant_code=_safe_str(f.get("plant_code")),
                    approver_role=_safe_str(f.get("approver_role")),
                    approver_name=_safe_str(f.get("approver_name")),
                    approver_email=_safe_str(f.get("approver_email")),
                    seniority_level=_safe_int(f.get("seniority_level"), 0),
                ))
            return rules
    else:
        records = _table(AT_APPROVER_MATRIX).all()
        rules = []
        for r in records:
            f = r["fields"]
            rules.append(ApproverRule(
                record_id=r["id"],
                rule_id=_safe_str(f.get("rule_id")),
                trigger=_safe_str(f.get("trigger")),
                value_band=_safe_str(f.get("value_band")),
                categories=_safe_str(f.get("categories")),
                plant_code=_safe_str(f.get("plant_code")),
                approver_role=_safe_str(f.get("approver_role")),
                approver_name=_safe_str(f.get("approver_name")),
                approver_email=_safe_str(f.get("approver_email")),
                seniority_level=_safe_int(f.get("seniority_level"), 0),
            ))
        return rules


# ═══════════════════════════════════════════════════════════════════════════
# Prior Invoiced
# ═══════════════════════════════════════════════════════════════════════════

def get_prior_invoices(po_number: str, po_item: int) -> list[PriorInvoice]:
    """Fetch prior invoiced records for a specific PO line."""
    if is_sql_erp_source():
        with _get_db() as conn:
            rows = conn.execute(
                "SELECT * FROM prior_invoice WHERE po_number = ? AND CAST(po_item AS INTEGER) = ?",
                (str(po_number), int(po_item)),
            ).fetchall()
            priors = []
            for r in rows:
                f = dict(r)
                priors.append(PriorInvoice(
                    record_id=f.get("record_id", ""),
                    invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                    fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
                    invoice_line_number=_safe_int(f.get("invoice_line_number"), 1),
                    vendor_id=_safe_str(f.get("vendor_id")),
                    vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
                    invoice_date=_safe_str(f.get("invoice_date")),
                    posting_date=_safe_str(f.get("posting_date")),
                    po_number=_safe_str(f.get("po_number")),
                    po_item=_safe_int(f.get("po_item")),
                    material_id=_safe_str(f.get("material_id")),
                    invoiced_qty=_safe_float(f.get("invoiced_qty")),
                    order_unit=_safe_str(f.get("order_unit")),
                    unit_price=_safe_float(f.get("unit_price")),
                    net_amount=_safe_float(f.get("net_amount")),
                    final_invoice_flag=_safe_str(f.get("final_invoice_flag")),
                    status=_safe_str(f.get("status"), "Posted"),
                    reversal_date=_safe_str(f.get("reversal_date")),
                ))
            return priors
    else:
        records = _table(AT_PRIOR_INVOICE).all(
            formula=f"AND({{po_number}}='{po_number}', {{po_item}}={po_item})"
        )
        priors = []
        for r in records:
            f = r["fields"]
            priors.append(PriorInvoice(
                record_id=r["id"],
                invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
                invoice_line_number=_safe_int(f.get("invoice_line_number"), 1),
                vendor_id=_safe_str(f.get("vendor_id")),
                vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
                invoice_date=_safe_str(f.get("invoice_date")),
                posting_date=_safe_str(f.get("posting_date")),
                po_number=_safe_str(f.get("po_number")),
                po_item=_safe_int(f.get("po_item")),
                material_id=_safe_str(f.get("material_id")),
                invoiced_qty=_safe_float(f.get("invoiced_qty")),
                order_unit=_safe_str(f.get("order_unit")),
                unit_price=_safe_float(f.get("unit_price")),
                net_amount=_safe_float(f.get("net_amount")),
                final_invoice_flag=_safe_str(f.get("final_invoice_flag")),
                status=_safe_str(f.get("status"), "Posted"),
                reversal_date=_safe_str(f.get("reversal_date")),
            ))
        return priors


def get_prior_invoices_for_po(po_number: str) -> list[PriorInvoice]:
    """Fetch ALL prior invoiced records for an entire PO (for CUM-1 check)."""
    if is_sql_erp_source():
        with _get_db() as conn:
            rows = conn.execute(
                "SELECT * FROM prior_invoice WHERE po_number = ?",
                (str(po_number),),
            ).fetchall()
            priors = []
            for r in rows:
                f = dict(r)
                priors.append(PriorInvoice(
                    record_id=f.get("record_id", ""),
                    invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                    fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
                    invoice_line_number=_safe_int(f.get("invoice_line_number"), 1),
                    vendor_id=_safe_str(f.get("vendor_id")),
                    vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
                    invoice_date=_safe_str(f.get("invoice_date")),
                    posting_date=_safe_str(f.get("posting_date")),
                    po_number=_safe_str(f.get("po_number")),
                    po_item=_safe_int(f.get("po_item")),
                    material_id=_safe_str(f.get("material_id")),
                    invoiced_qty=_safe_float(f.get("invoiced_qty")),
                    order_unit=_safe_str(f.get("order_unit")),
                    unit_price=_safe_float(f.get("unit_price")),
                    net_amount=_safe_float(f.get("net_amount")),
                    final_invoice_flag=_safe_str(f.get("final_invoice_flag")),
                    status=_safe_str(f.get("status"), "Posted"),
                    reversal_date=_safe_str(f.get("reversal_date")),
                ))
            return priors
    else:
        records = _table(AT_PRIOR_INVOICE).all(
            formula=f"{{po_number}}='{po_number}'"
        )
        priors = []
        for r in records:
            f = r["fields"]
            priors.append(PriorInvoice(
                record_id=r["id"],
                invoice_doc_number=_safe_str(f.get("invoice_doc_number")),
                fiscal_year=_safe_int(f.get("fiscal_year"), 2026),
                invoice_line_number=_safe_int(f.get("invoice_line_number"), 1),
                vendor_id=_safe_str(f.get("vendor_id")),
                vendor_invoice_number=_safe_str(f.get("vendor_invoice_number")),
                invoice_date=_safe_str(f.get("invoice_date")),
                posting_date=_safe_str(f.get("posting_date")),
                po_number=_safe_str(f.get("po_number")),
                po_item=_safe_int(f.get("po_item")),
                material_id=_safe_str(f.get("material_id")),
                invoiced_qty=_safe_float(f.get("invoiced_qty")),
                order_unit=_safe_str(f.get("order_unit")),
                unit_price=_safe_float(f.get("unit_price")),
                net_amount=_safe_float(f.get("net_amount")),
                final_invoice_flag=_safe_str(f.get("final_invoice_flag")),
                status=_safe_str(f.get("status"), "Posted"),
                reversal_date=_safe_str(f.get("reversal_date")),
            ))
        return priors
