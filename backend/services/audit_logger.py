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
from services.db_helper import get_audit_db, is_postgres_enabled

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
    details            TEXT    DEFAULT ''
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
    details            TEXT   DEFAULT ''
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
        conn.commit()
    _initialized = True


# ═══════════════════════════════════════════════════════════════════════════
# Public API
# ═══════════════════════════════════════════════════════════════════════════

def log_event(
    invoice_doc_number: str,
    event_type: str,
    outcome: str = "",
    actor: str = "system",
    details: str | dict = "",
) -> int:
    """Insert an immutable audit row. Returns the new row id."""
    _ensure_initialized()
    now = datetime.now(IST).isoformat()
    if isinstance(details, dict):
        details = json.dumps(details, default=str)
    with get_audit_db() as conn:
        if conn.is_postgres:
            cur = conn.execute(
                """
                INSERT INTO audit_log (timestamp, invoice_doc_number, event_type, outcome, actor, details)
                VALUES (?, ?, ?, ?, ?, ?)
                RETURNING id
                """,
                (now, invoice_doc_number, event_type, outcome, actor, details),
            )
            row = cur.fetchone()
            row_id = int(row["id"]) if row else 0
        else:
            cur = conn.execute(
                """
                INSERT INTO audit_log (timestamp, invoice_doc_number, event_type, outcome, actor, details)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (now, invoice_doc_number, event_type, outcome, actor, details),
            )
            row_id = cur.lastrowid or 0
        conn.commit()
    logger.info(
        f"Audit [{event_type}] invoice={invoice_doc_number} outcome={outcome} actor={actor}"
    )
    return row_id


def get_logs(
    invoice_doc_number: Optional[str] = None,
    limit: int = 200,
    offset: int = 0,
) -> list[AuditLogEntry]:
    """Query audit logs, optionally filtered by invoice."""
    _ensure_initialized()
    with get_audit_db() as conn:
        if invoice_doc_number:
            rows = conn.execute(
                "SELECT * FROM audit_log WHERE invoice_doc_number = ? ORDER BY id DESC LIMIT ? OFFSET ?",
                (invoice_doc_number, limit, offset),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM audit_log ORDER BY id DESC LIMIT ? OFFSET ?",
                (limit, offset),
            ).fetchall()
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


def get_log_count(invoice_doc_number: Optional[str] = None) -> int:
    _ensure_initialized()
    with get_audit_db() as conn:
        if invoice_doc_number:
            row = conn.execute(
                "SELECT COUNT(*) as cnt FROM audit_log WHERE invoice_doc_number = ?",
                (invoice_doc_number,),
            ).fetchone()
        else:
            row = conn.execute("SELECT COUNT(*) as cnt FROM audit_log").fetchone()
    return row["cnt"]
