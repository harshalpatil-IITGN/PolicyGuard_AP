"""
One-Command Migration Script: SQLite (data/local_erp.db & data/audit.db) -> Supabase (PostgreSQL).

Usage (from project root):
    backend\\venv\\Scripts\\python.exe backend\\scripts\\migrate_to_supabase.py

Prerequisites:
    Set DATABASE_URL in backend/.env (from Supabase Dashboard -> Project Settings -> Database -> URI).
"""

from __future__ import annotations

import sqlite3
import sys
from pathlib import Path

# Ensure backend/ is importable
BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import psycopg2
import psycopg2.extras

import config

ERP_TABLES_IN_ORDER = [
    "tenants",
    "users",
    "password_resets",
    "vendor",
    "material",
    "unit_conversion",
    "po_header",
    "po_line",
    "goods_receipt",
    "invoice_header",
    "invoice_line",
    "prior_invoice",
    "approver_matrix",
]


def _quote_ident(name: str) -> str:
    """Safely double-quote PostgreSQL identifiers (preserves case & handles reserved words like 'trigger')."""
    escaped = name.replace('"', '""')
    return f'"{escaped}"'


def _sqlite_col_to_pg_type(col_type: str, is_pk: bool, table_name: str, col_name: str) -> str:
    upper = (col_type or "TEXT").upper()
    if table_name == "audit_log" and col_name == "id":
        return "SERIAL"
    if "INT" in upper:
        return "INTEGER"
    if "REAL" in upper or "FLOAT" in upper or "DOUBLE" in upper:
        return "DOUBLE PRECISION"
    return "TEXT"


def _build_pg_create_table(sqlite_conn: sqlite3.Connection, table_name: str) -> tuple[str, list[str], list[str]]:
    """Inspect SQLite PRAGMA table_info and build equivalent PostgreSQL CREATE TABLE DDL."""
    cols_info = sqlite_conn.execute(f"PRAGMA table_info({_quote_ident(table_name)})").fetchall()
    col_defs: list[str] = []
    col_names: list[str] = []
    pk_cols: list[str] = []

    for col in cols_info:
        # PRAGMA table_info: cid, name, type, notnull, dflt_value, pk
        name = col["name"]
        col_type = col["type"]
        notnull = bool(col["notnull"])
        dflt = col["dflt_value"]
        pk = bool(col["pk"])

        col_names.append(name)
        if pk:
            pk_cols.append(name)

        pg_type = _sqlite_col_to_pg_type(col_type, pk, table_name, name)
        parts = [_quote_ident(name), pg_type]
        if pk and table_name != "audit_log":
            parts.append("PRIMARY KEY")
        elif table_name == "audit_log" and name == "id":
            parts.append("PRIMARY KEY")
        elif notnull:
            parts.append("NOT NULL")
        if dflt is not None and not (table_name == "audit_log" and name == "id"):
            parts.append(f"DEFAULT {dflt}")
        col_defs.append(" ".join(parts))

    # Add UNIQUE constraints matching SQLite schema
    if table_name == "users" and "email" in col_names:
        col_defs.append("UNIQUE (email)")
    if table_name == "password_resets" and "token" in col_names:
        col_defs.append("UNIQUE (token)")

    ddl = f"CREATE TABLE IF NOT EXISTS {_quote_ident(table_name)} (\n    " + ",\n    ".join(col_defs) + "\n);"
    return ddl, col_names, pk_cols


def _migrate_sqlite_db(
    sqlite_path: Path,
    pg_conn,
    table_list: list[str],
) -> list[tuple[str, int, int]]:
    """Create tables and copy all rows from a SQLite DB into Supabase PostgreSQL."""
    if not sqlite_path.exists():
        print(f"Skipping missing SQLite file: {sqlite_path}")
        return []

    sqlite_conn = sqlite3.connect(str(sqlite_path))
    sqlite_conn.row_factory = sqlite3.Row
    results: list[tuple[str, int, int]] = []

    try:
        existing_tables = {
            r["name"]
            for r in sqlite_conn.execute(
                "SELECT name FROM sqlite_master WHERE type='table'"
            ).fetchall()
        }

        pg_cur = pg_conn.cursor()

        for table_name in table_list:
            if table_name not in existing_tables:
                continue

            ddl, col_names, pk_cols = _build_pg_create_table(sqlite_conn, table_name)
            pg_cur.execute(ddl)

            rows = sqlite_conn.execute(f"SELECT * FROM {_quote_ident(table_name)}").fetchall()
            sqlite_count = len(rows)

            if sqlite_count > 0:
                quoted_cols = ", ".join(_quote_ident(c) for c in col_names)
                conflict_target = ", ".join(_quote_ident(p) for p in pk_cols) if pk_cols else ""
                conflict_clause = f"ON CONFLICT ({conflict_target}) DO NOTHING" if conflict_target else ""
                insert_sql = (
                    f"INSERT INTO {_quote_ident(table_name)} ({quoted_cols}) "
                    f"VALUES %s {conflict_clause}"
                )
                values = [tuple(row[c] for c in col_names) for row in rows]
                psycopg2.extras.execute_values(pg_cur, insert_sql, values, page_size=500)

            if table_name == "audit_log":
                pg_cur.execute("CREATE INDEX IF NOT EXISTS idx_audit_invoice ON audit_log(invoice_doc_number);")
                pg_cur.execute(
                    "SELECT setval(pg_get_serial_sequence('audit_log', 'id'), COALESCE((SELECT MAX(id) FROM audit_log), 1));"
                )

            pg_conn.commit()
            pg_cur.execute(f"SELECT COUNT(*) FROM {_quote_ident(table_name)}")
            pg_count = pg_cur.fetchone()[0]
            results.append((table_name, sqlite_count, pg_count))

        # Add lookup indexes for fast 3-way match queries
        migrated_tables = {r[0] for r in results}
        index_specs = [
            ("invoice_header", "CREATE INDEX IF NOT EXISTS idx_inv_hdr_doc ON invoice_header(invoice_doc_number);"),
            ("invoice_line", "CREATE INDEX IF NOT EXISTS idx_inv_line_doc ON invoice_line(invoice_doc_number);"),
            ("po_header", "CREATE INDEX IF NOT EXISTS idx_po_hdr_num ON po_header(po_number);"),
            ("po_line", "CREATE INDEX IF NOT EXISTS idx_po_line_num ON po_line(po_number);"),
            ("goods_receipt", "CREATE INDEX IF NOT EXISTS idx_gr_po_num ON goods_receipt(po_number);"),
            ("prior_invoice", "CREATE INDEX IF NOT EXISTS idx_prior_inv_po ON prior_invoice(po_number);"),
        ]
        for tbl_name, idx_sql in index_specs:
            if tbl_name in migrated_tables:
                pg_cur.execute(idx_sql)
        pg_conn.commit()

    finally:
        sqlite_conn.close()

    return results


def main() -> int:
    db_url = config.DATABASE_URL
    if not db_url:
        print("ERROR: DATABASE_URL is not set.")
        print("Please add DATABASE_URL=postgresql://... to backend/.env first.")
        return 1

    print("Connecting to Supabase PostgreSQL...")
    connect_kwargs = {"connect_timeout": 15}
    if "sslmode=" not in db_url and "localhost" not in db_url and "127.0.0.1" not in db_url:
        connect_kwargs["sslmode"] = "require"

    pg_conn = psycopg2.connect(db_url, **connect_kwargs)
    print("Connected successfully!\n")

    try:
        erp_stats = _migrate_sqlite_db(config.LOCAL_ERP_DB_PATH, pg_conn, ERP_TABLES_IN_ORDER)
        audit_stats = _migrate_sqlite_db(config.AUDIT_DB_PATH, pg_conn, ["audit_log"])

        all_stats = erp_stats + audit_stats
        print(f"{'Table':<22} | {'SQLite Rows':>12} | {'Supabase Rows':>13}")
        print("-" * 55)
        for tbl, src_cnt, dst_cnt in all_stats:
            print(f"{tbl:<22} | {src_cnt:>12} | {dst_cnt:>13}")
        print("\nMigration completed successfully!")
        return 0
    finally:
        pg_conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
