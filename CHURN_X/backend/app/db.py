import json
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .dataset import ARTIFACT_DIR

DB_PATH = ARTIFACT_DIR / "churnx.sqlite"


def connection() -> sqlite3.Connection:
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(DB_PATH)
    db.row_factory = sqlite3.Row
    return db


def initialize() -> None:
    with connection() as db:
        db.execute("""
            CREATE TABLE IF NOT EXISTS training_runs (
                run_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                config TEXT NOT NULL,
                metrics TEXT,
                status TEXT NOT NULL
            )
        """)
        db.execute("""
            CREATE TABLE IF NOT EXISTS prediction_events (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                customer_id TEXT,
                probability REAL NOT NULL,
                threshold REAL NOT NULL
            )
        """)


def record_run(run_id: str, config: dict[str, Any], status: str, metrics: dict[str, Any] | None = None) -> None:
    initialize()
    with connection() as db:
        db.execute(
            "INSERT OR REPLACE INTO training_runs VALUES (?, ?, ?, ?, ?)",
            (run_id, datetime.now(timezone.utc).isoformat(), json.dumps(config), json.dumps(metrics), status),
        )


def record_prediction(probability: float, threshold: float, customer_id: str | None = None) -> None:
    initialize()
    with connection() as db:
        db.execute(
            "INSERT INTO prediction_events (created_at, customer_id, probability, threshold) VALUES (?, ?, ?, ?)",
            (datetime.now(timezone.utc).isoformat(), customer_id, probability, threshold),
        )


def recent_runs(limit: int = 8) -> list[dict[str, Any]]:
    initialize()
    with connection() as db:
        rows = db.execute("SELECT * FROM training_runs ORDER BY created_at DESC LIMIT ?", (limit,)).fetchall()
    return [{"run_id": row["run_id"], "created_at": row["created_at"], "config": json.loads(row["config"]), "metrics": json.loads(row["metrics"]) if row["metrics"] else None, "status": row["status"]} for row in rows]
