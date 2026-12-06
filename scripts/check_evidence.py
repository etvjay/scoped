"""Check the evidence ledger's shape, without asserting chain state."""

import argparse
from datetime import datetime
import json
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PLACEHOLDERS = {"tbd", "todo", "unknown", "placeholder", "n/a"}
STATUSES = {"passed", "failed", "blocked", "skipped", "simulated"}


def filled(value):
    return isinstance(value, str) and bool(value.strip()) and value.strip().lower() not in PLACEHOLDERS


def artifact_exists(value, root):
    if not filled(value):
        return False
    try:
        parsed = urlsplit(value)
        if parsed.scheme or parsed.netloc:
            return parsed.scheme == "https" and bool(parsed.hostname) and not (
                parsed.username or parsed.password
            )
        path = Path(value)
        if path.is_absolute() or ".." in path.parts:
            return False
        path = (root / path).resolve()
        return path.is_relative_to(root) and path.is_file()
    except (ValueError, OSError, RuntimeError):
        return False


def utc_time(value):
    if not filled(value) or "T" not in value or not value.endswith("Z"):
        return False
    try:
        datetime.fromisoformat(value)
    except ValueError:
        return False
    return True


def validate(data, root):
    if not isinstance(data, dict):
        return ["ledger must be an object"]

    errors = []
    ids = set()
    passed = set()
    root = root.resolve()
    for group, fields in (
        ("checks", ("id", "claim", "procedure", "revision", "expected", "observed")),
        ("deployments", ("id", "network", "chain_id", "address", "transaction_id", "block")),
    ):
        items = data.get(group)
        if not isinstance(items, list):
            errors.append(f"{group} must be a list")
            continue
        for index, item in enumerate(items):
            label = f"{group}[{index}]"
            if not isinstance(item, dict):
                errors.append(f"{label} must be an object")
                continue
            before = len(errors)
            for field in fields:
                if not filled(item.get(field)):
                    errors.append(f"{label}.{field} must be a non-placeholder string")
            identifier = item.get("id")
            if filled(identifier):
                if identifier in ids:
                    errors.append(f"{label}.id must be unique")
                ids.add(identifier)

            if group == "checks":
                status = item.get("status")
                if not isinstance(status, str) or status not in STATUSES:
                    errors.append(f"{label}.status is invalid")
                if not utc_time(item.get("checked_at")):
                    errors.append(f"{label}.checked_at must be an ISO 8601 UTC timestamp ending in Z")
                if status in ("passed", "simulated") or "artifact" in item:
                    if not artifact_exists(item.get("artifact"), root):
                        errors.append(f"{label}.artifact must be an existing local file or HTTPS link")
                if status == "passed" and len(errors) == before:
                    passed.add(identifier)
            else:
                check_id = item.get("check_id")
                if not filled(check_id) or check_id not in passed:
                    errors.append(f"{label}.check_id must reference a valid, passed check")
                if not artifact_exists(item.get("proof"), root):
                    errors.append(f"{label}.proof must be an existing local file or HTTPS link")
    return errors


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ledger", type=Path, nargs="?", default=ROOT / "evidence/ledger.json")
    args = parser.parse_args()
    try:
        data = json.loads(args.ledger.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        parser.exit(1, f"Could not read evidence ledger: {exc}\n")
    errors = validate(data, ROOT)
    if errors:
        parser.exit(1, "\n".join(errors) + "\n")
    print(f"Ledger structure valid: {len(data['checks'])} checks, "
          f"{len(data['deployments'])} deployments recorded. Chain state not checked.")


if __name__ == "__main__":
    main()
