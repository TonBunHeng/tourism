"""
One-off cleanup: delete chat sessions whose IDs were guessable.

Before session IDs were made random, the chatbot stored history under IDs anyone could
guess (Laravel's user_<id>_<YYYYMMDD> and the chatbot's session_<8 hex>). Because
/api/chat loads history by session ID alone, those conversations could be read back by
guessing the ID. This removes them from the SQLite store and its JSON backup.

What users see in the tourist app is unaffected: their chat history lives in the Laravel
database (ai_conversations / ai_messages), which checks ownership. Only the chatbot's own
copy, used as model context, is removed.

Usage (from the aichatbot folder):
    .venv/bin/python scripts/purge_legacy_sessions.py            # dry run: report only
    .venv/bin/python scripts/purge_legacy_sessions.py --apply    # delete
    .venv/bin/python scripts/purge_legacy_sessions.py --db /path/to/conversations.db --apply
"""

import argparse
import json
import os
import sqlite3
import sys

BACKEND_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.core.config import settings  # noqa: E402
from app.services.memory_service import LEGACY_SESSION_ID_RE  # noqa: E402


def find_legacy_sessions(conn: sqlite3.Connection) -> dict:
    """Return {session_id: message_count} for every legacy-format session."""
    counts = {}
    for (sid,) in conn.execute("SELECT session_id FROM messages UNION SELECT session_id FROM sessions"):
        if sid and LEGACY_SESSION_ID_RE.match(sid.strip()):
            counts[sid] = 0
    for sid, n in conn.execute("SELECT session_id, COUNT(*) FROM messages GROUP BY session_id"):
        if sid in counts:
            counts[sid] = n
    return counts


def purge_json_backup(path: str) -> int:
    """Drop legacy sessions from chat_history.json (MemoryService restores from it)."""
    if not os.path.isfile(path):
        return 0
    with open(path, "r", encoding="utf-8") as f:
        data = json.load(f)
    if not isinstance(data, list):
        return 0
    kept = [s for s in data if not LEGACY_SESSION_ID_RE.match(str(s.get("session_id") or "").strip())]
    removed = len(data) - len(kept)
    if removed:
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(kept, f, ensure_ascii=False, indent=2)
        os.replace(tmp, path)
    return removed


def main() -> int:
    parser = argparse.ArgumentParser(description="Delete chat sessions with guessable legacy IDs.")
    parser.add_argument("--db", default=settings.SQLITE_DB_PATH, help="SQLite database path")
    parser.add_argument("--apply", action="store_true", help="Actually delete (default is a dry run)")
    args = parser.parse_args()

    if not os.path.isfile(args.db):
        print(f"Database not found: {args.db}")
        return 1

    json_path = os.path.join(os.path.dirname(args.db), "chat_history.json")
    conn = sqlite3.connect(args.db, timeout=30.0)
    try:
        legacy = find_legacy_sessions(conn)
        user_day = sum(1 for s in legacy if "user_" in s)
        print(f"Database: {args.db}")
        print(f"Legacy sessions found: {len(legacy)} "
              f"({user_day} user_<id>_<date>, {len(legacy) - user_day} session_<8 hex>), "
              f"{sum(legacy.values())} messages")

        if not legacy:
            print("Nothing to delete.")
            return 0
        if not args.apply:
            print("Dry run: nothing deleted. Re-run with --apply to delete.")
            return 0

        ids = list(legacy)
        with conn:
            for i in range(0, len(ids), 500):
                chunk = ids[i:i + 500]
                marks = ",".join("?" * len(chunk))
                conn.execute(f"DELETE FROM messages WHERE session_id IN ({marks})", chunk)
                conn.execute(f"DELETE FROM sessions WHERE session_id IN ({marks})", chunk)

        # Deleted rows stay in free pages and the WAL until the file is rebuilt.
        conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
        conn.execute("VACUUM")
    finally:
        conn.close()

    removed_json = purge_json_backup(json_path)
    print(f"Deleted {len(legacy)} sessions from the database and {removed_json} from {os.path.basename(json_path)}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
