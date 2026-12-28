"""Run every check: python scripts/check.py. Checks that do not touch each other run together."""

import os
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from dev import API, NEXT, WEB, start_database, step

E2E_BUILD = {"NEXT_DIST_DIR": ".next-e2e", "NEXT_PUBLIC_API_URL": "http://localhost:8011"}


def check(name: str, *commands: list[str], cwd: Path) -> bool:
    began, output = time.monotonic(), ""
    for command in commands:
        result = subprocess.run(
            command,
            cwd=cwd,
            env=os.environ | E2E_BUILD | {"PYTHONUTF8": "1", "FORCE_COLOR": "0"},
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            encoding="utf-8",
            errors="replace",
        )
        output += result.stdout
        if result.returncode:
            break
    good = result.returncode == 0
    lines = output.strip().splitlines()
    print(f"{'PASS' if good else 'FAIL'}  {name}  ({time.monotonic() - began:.0f} s)", flush=True)
    if not good:
        print("\n".join(lines[-60:]), flush=True)
    return good


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    start_database()
    step(["uv", "sync", "--quiet"], API)
    py = ["uv", "run", "--no-sync"]
    with ThreadPoolExecutor() as pool:
        results = [
            pool.submit(check, "Python lint", [*py, "ruff", "check", ".", "../scripts"],
                        [*py, "ruff", "format", "--check", "."], cwd=API),
            pool.submit(check, "Python types", [*py, "mypy"], cwd=API),
            pool.submit(check, "API tests", [*py, "pytest", "-q"], cwd=API),
            pool.submit(check, "Web lint", ["node", "node_modules/eslint/bin/eslint.js", "."],
                        cwd=WEB),
            pool.submit(check, "Web build, types and browser tests", ["node", NEXT, "build"],
                        ["node", "node_modules/@playwright/test/cli.js", "test"], cwd=WEB),
        ]  # fmt: skip
    passed = all(result.result() for result in results)
    print("\nEverything passed." if passed else "\nSomething failed. See above.")
    sys.exit(not passed)


if __name__ == "__main__":
    main()
