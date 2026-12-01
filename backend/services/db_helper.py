"""
Unified Database Helper — Seamlessly supports Supabase (PostgreSQL) and local SQLite.

When `ERP_DATA_SOURCE == "supabase"` (or `DATABASE_URL` is configured with non-airtable/local mode),
connections target Supabase PostgreSQL via `psycopg2` using `?` -> `%s` parameter translation
and dict-like rows compatible with `sqlite3.Row`.
"""

from __future__ import annotations

import logging
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Optional

from config import AUDIT_DB_PATH, DATABASE_URL, ERP_DATA_SOURCE, LOCAL_ERP_DB_PATH

logger = logging.getLogger(__name__)


def is_postgres_enabled() -> bool:
    """Return True if Supabase PostgreSQL should be used for database operations."""
    return ERP_DATA_SOURCE == "supabase"


def is_sql_erp_source() -> bool:
    """Return True if ERP operations should query SQL (either local SQLite or Supabase Postgres)."""
    return ERP_DATA_SOURCE in ("local", "supabase")


class _PgCursorWrapper:
    """Wraps a psycopg2 cursor so callers get sqlite3-like ergonomics."""

    def __init__(self, cursor) -> None:
        self._cursor = cursor

    def fetchone(self):
        return self._cursor.fetchone()

    def fetchall(self):
        return self._cursor.fetchall()

    @property
    def rowcount(self) -> int:
        return self._cursor.rowcount

    @property
    def lastrowid(self) -> Optional[int]:
        return getattr(self._cursor, "lastrowid", None)


class _PgConnectionWrapper:
    """Wraps a psycopg2 connection with sqlite3-compatible `.execute()` & context semantics."""

    def __init__(self, conn) -> None:
        self._conn = conn
        self.is_postgres = True

    def execute(self, sql: str, params: Optional[tuple | list] = None) -> _PgCursorWrapper:
        pg_sql = sql.replace("?", "%s")
        cur = self._conn.cursor()
        cur.execute(pg_sql, tuple(params) if params is not None else None)
        return _PgCursorWrapper(cur)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


class _SqliteConnectionWrapper:
    """Thin marker wrapper around sqlite3.Connection."""

    def __init__(self, conn: sqlite3.Connection) -> None:
        self._conn = conn
        self.is_postgres = False

    def execute(self, sql: str, params: Optional[tuple | list] = None):
        if params is not None:
            return self._conn.execute(sql, params)
        return self._conn.execute(sql)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        self._conn.close()


def _open_pg_connection() -> _PgConnectionWrapper:
    if not DATABASE_URL:
        raise RuntimeError(
            "ERP_DATA_SOURCE is set to 'supabase' but DATABASE_URL is empty. "
            "Set DATABASE_URL in backend/.env or your environment variables."
        )
    import psycopg2
    import psycopg2.extras

    connect_kwargs: dict[str, Any] = {
        "cursor_factory": psycopg2.extras.RealDictCursor,
        "connect_timeout": 10,
    }
    if "sslmode=" not in DATABASE_URL and "localhost" not in DATABASE_URL and "127.0.0.1" not in DATABASE_URL:
        connect_kwargs["sslmode"] = "require"

    conn = psycopg2.connect(DATABASE_URL, **connect_kwargs)
    return _PgConnectionWrapper(conn)


@contextmanager
def get_db_connection(sqlite_path: Path = LOCAL_ERP_DB_PATH):
    """Yield a unified DB connection (Supabase Postgres or local SQLite)."""
    if is_postgres_enabled():
        conn = _open_pg_connection()
        try:
            yield conn
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()
    else:
        raw_conn = sqlite3.connect(str(sqlite_path))
        raw_conn.row_factory = sqlite3.Row
        conn = _SqliteConnectionWrapper(raw_conn)
        try:
            yield conn
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()


@contextmanager
def get_erp_db():
    """Context manager for ERP + Auth database (Supabase Postgres or local_erp.db)."""
    with get_db_connection(LOCAL_ERP_DB_PATH) as conn:
        yield conn


@contextmanager
def get_audit_db():
    """Context manager for immutable audit database (Supabase Postgres or audit.db)."""
    with get_db_connection(AUDIT_DB_PATH) as conn:
        yield conn
