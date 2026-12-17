#!/usr/bin/env python3
"""Summarize /api/admin/digest HTTP responses for GitHub Actions logs.

Prints ONLY:
  - HTTP status code
  - lead count
  - boolean sent / emailed / webhooked flags when present

Never echoes the response body. Malformed or non-JSON bodies get a generic
error. Exits non-zero when the HTTP status is outside 2xx or the body cannot
be parsed as a JSON object.
"""

from __future__ import annotations

import json
import sys


def _bool_flag(data: dict, key: str) -> str | None:
    value = data.get(key)
    if isinstance(value, bool):
        return f"{key}={'true' if value else 'false'}"
    return None


def summarize(http_code: str, body: str) -> tuple[list[str], int]:
    lines = [f"HTTP {http_code}"]
    exit_code = 0

    try:
        code_int = int(http_code)
    except ValueError:
        lines.append("Digest endpoint returned a non-numeric HTTP status")
        return lines, 1

    if code_int < 200 or code_int >= 300:
        lines.append(f"Digest endpoint returned {http_code}")
        exit_code = 1

    try:
        data = json.loads(body)
    except json.JSONDecodeError:
        lines.append("Digest response was not valid JSON")
        return lines, 1

    if not isinstance(data, dict):
        lines.append("Digest response was malformed")
        return lines, 1

    count = data.get("count")
    if isinstance(count, int) and not isinstance(count, bool):
        lines.append(f"lead_count={count}")
    else:
        lines.append("lead_count=unknown")

    for key in ("sent", "emailed", "webhooked"):
        flag = _bool_flag(data, key)
        if flag is not None:
            lines.append(flag)

    return lines, exit_code


def main(argv: list[str]) -> int:
    if len(argv) != 2:
        print("Usage: summarize_digest_response.py <http_code> < body", file=sys.stderr)
        return 1

    http_code = argv[1]
    body = sys.stdin.read()
    lines, exit_code = summarize(http_code, body)
    for line in lines:
        # Status / count / flags go to stdout; failure notes also stay on stdout
        # so Actions always shows a consistent summary without body content.
        print(line)
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
