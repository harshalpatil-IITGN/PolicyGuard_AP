"""
SQL-backed immutable audit logger (Supabase PostgreSQL or local SQLite).

Every match run, status change, and approver action is logged here — NOT to
Airtable (free-tier row-limit protection).
"""

from __future__ import annotations

import json
import logging
from datetime import datetime
from typing import Optional

from config import IST
from models.schemas import AuditLogEntry
from services.db_helper import get_audit_db

logger = logging.getLogger(__name__)

# ═══════════════════════════════════════════════════════════════════════════
# DB bootstrap
# ═══════════════════════════════════════════════════════════════════════════

_CREATE_TABLE_SQLITE = """
CREATE TABLE IF NOT EXISTS audit_log (
    id                 INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp          TEXT    NOT NULL,
    invoice_doc_number TEXT    NOT NULL,
    event_type         TEXT    NOT NULL,
    outcome            TEXT    DEFAULT '',
    actor              TEXT    DEFAULT '',
    details            TEXT    DEFAULT '',
    tenant_id          TEXT    DEFAULT 'sandbox'
);
"""

_CREATE_TABLE_PG = """
CREATE TABLE IF NOT EXISTS audit_log (
    id                 SERIAL PRIMARY KEY,
    timestamp          TEXT   NOT NULL,
    invoice_doc_number TEXT   NOT NULL,
    event_type         TEXT   NOT NULL,
    outcome            TEXT   DEFAULT '',
    actor              TEXT   DEFAULT '',
    details            TEXT   DEFAULT '',
    tenant_id          TEXT   DEFAULT 'sandbox'
);
"""

_CREATE_INDEX = """
CREATE INDEX IF NOT EXISTS idx_audit_invoice
ON audit_log(invoice_doc_number);
"""

_initialized = False


def _ensure_initialized() -> None:
    global _initialized
    if _initialized:
        return
    with get_audit_db() as conn:
        ddl = _CREATE_TABLE_PG if conn.is_postgres else _CREATE_TABLE_SQLITE
        conn.execute(ddl)
        conn.execute(_CREATE_INDEX)
        if conn.is_postgres:
            conn.execute("ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS tenant_id TEXT DEFAULT 'sandbox'")
        else:
            cols = [r[1] for r in conn.execute("PRAGMA table_info(audit_log)").fetchall()]
            if "tenant_id" not in cols:
                conn.execute("ALTER TABLE audit_log ADD COLUMN tenant_id TEXT DEFAULT 'sandbox'")
        conn.commit()
    _initialized = True


def _tenant_filter(tenant_id: Optional[str]) -> tuple[str, list]:
    if not tenant_id:
        return "", []
    if tenant_id == "sandbox":
        return "(tenant_id = 'sandbox' OR tenant_id IS NULL)", []
    return "tenant_id = ?", [tenant_id]


# ═══════════════════════════════════════════════════════════════════════════
# Public API
# ═══════════════════════════════════════════════════════════════════════════

def log_event(
    invoice_doc_number: str,
    event_type: str,
    outcome: str = "",
    actor: str = "system",
    details: str | dict = "",
    tenant_id: str = "sandbox",
) -> int:
    """Insert an immutable audit row. Returns the new row id."""
    _ensure_initialized()
    now = datetime.now(IST).isoformat()
    if isinstance(details, dict):
        details = json.dumps(details, default=str)
    resolved_tenant = tenant_id or "sandbox"
    with get_audit_db() as conn:
        if conn.is_postgres:
            cur = conn.execute(
                """
                INSERT INTO audit_log (timestamp, invoice_doc_number, event_type, outcome, actor, details, tenant_id)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                RETURNING id
                """,
                (now, invoice_doc_number, event_type, outcome, actor, details, resolved_tenant),
            )
            row = cur.fetchone()
            row_id = int(row["id"]) if row else 0
        else:
            cur = conn.execute(
                """
                INSERT INTO audit_log (timestamp, invoice_doc_number, event_type, outcome, actor, details, tenant_id)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (now, invoice_doc_number, event_type, outcome, actor, details, resolved_tenant),
            )
            row_id = cur.lastrowid or 0
        conn.commit()
    logger.info(
        f"Audit [{event_type}] invoice={invoice_doc_number} outcome={outcome} actor={actor} tenant={resolved_tenant}"
    )
    return row_id


def get_logs(
    invoice_doc_number: Optional[str] = None,
    limit: int = 200,
    offset: int = 0,
    tenant_id: Optional[str] = None,
) -> list[AuditLogEntry]:
    """Query audit logs, optionally filtered by invoice and tenant."""
    _ensure_initialized()
    clauses: list[str] = []
    params: list = []
    if invoice_doc_number:
        clauses.append("invoice_doc_number = ?")
        params.append(invoice_doc_number)
    t_clause, t_params = _tenant_filter(tenant_id)
    if t_clause:
        clauses.append(t_clause)
        params.extend(t_params)

    sql = "SELECT * FROM audit_log"
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)
    sql += " ORDER BY id DESC LIMIT ? OFFSET ?"
    params.extend([limit, offset])

    with get_audit_db() as conn:
        rows = conn.execute(sql, tuple(params)).fetchall()

    return [
        AuditLogEntry(
            id=row["id"],
            timestamp=row["timestamp"],
            invoice_doc_number=row["invoice_doc_number"],
            event_type=row["event_type"],
            outcome=row["outcome"],
            actor=row["actor"],
            details=row["details"],
        )
        for row in rows
    ]


def get_log_count(
    invoice_doc_number: Optional[str] = None,
    tenant_id: Optional[str] = None,
) -> int:
    _ensure_initialized()
    clauses: list[str] = []
    params: list = []
    if invoice_doc_number:
        clauses.append("invoice_doc_number = ?")
        params.append(invoice_doc_number)
    t_clause, t_params = _tenant_filter(tenant_id)
    if t_clause:
        clauses.append(t_clause)
        params.extend(t_params)

    sql = "SELECT COUNT(*) as cnt FROM audit_log"
    if clauses:
        sql += " WHERE " + " AND ".join(clauses)

    with get_audit_db() as conn:
        row = conn.execute(sql, tuple(params)).fetchone()
    return row["cnt"]
