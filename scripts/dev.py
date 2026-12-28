"""Start everything: python scripts/dev.py, then open http://localhost:3010

--e2e starts a separate copy with made-up captions for the browser tests.
"""

import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
API, WEB = ROOT / "api", ROOT / "web"
PYTHON = API / ".venv" / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
NEXT = "node_modules/next/dist/bin/next"


def step(command: list[str], cwd: Path = ROOT) -> None:
    program = shutil.which(command[0])
    if not program:
        sys.exit(f"{command[0]} is not installed.")
    if subprocess.run([program, *command[1:]], cwd=cwd).returncode:
        sys.exit(f"This step failed: {' '.join(command)}")


def start_database() -> None:
    if subprocess.run(["docker", "info"], capture_output=True).returncode:
        sys.exit("Docker is not running. Open Docker Desktop, wait until it is ready, try again.")
    step(["docker", "compose", "up", "-d", "--wait", "--quiet-pull"])


def stop(process: subprocess.Popen[bytes]) -> None:
    if process.poll() is not None:
        return
    if os.name == "nt":
        # Next.js starts child processes, so end the whole tree of this one process.
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(process.pid)], capture_output=True)
    else:
        process.terminate()


def wait_for(url: str, process: subprocess.Popen[bytes]) -> None:
    for _ in range(120):
        if process.poll() is not None:
            sys.exit("The API could not start. See the text above.")
        try:
            urllib.request.urlopen(url, timeout=2).close()
            return
        except OSError:
            time.sleep(0.25)
    sys.exit("The API did not answer in time.")


def main() -> None:
    e2e = "--e2e" in sys.argv
    api_port, web_port = (8011, 3011) if e2e else (8010, 3010)
    env = os.environ | {
        "PYTHONUTF8": "1",
        "WEB_ORIGIN": f"http://localhost:{web_port}",
        "NEXT_PUBLIC_API_URL": f"http://localhost:{api_port}",
    }
    start_database()
    if e2e:
        psql = ["docker", "compose", "exec", "-T", "db", "psql", "-q", "-U", "lecturebridge"]
        for sql in ("DROP DATABASE IF EXISTS lecturebridge_e2e WITH (FORCE)",
                    "CREATE DATABASE lecturebridge_e2e"):  # fmt: skip
            step([*psql, "-d", "postgres", "-c", sql])
        server = "postgresql+psycopg://lecturebridge:lecturebridge@127.0.0.1:5433"
        env |= {
            "APP_ENV": "test",
            "SPEECH_PROVIDER": "fake",
            "DATABASE_URL": f"{server}/lecturebridge_e2e",
            "STORAGE_DIR": tempfile.mkdtemp(prefix="lecturebridge-e2e-"),
            "NEXT_DIST_DIR": ".next-e2e",
        }
    else:
        step(["uv", "sync", "--quiet"], API)
        if not (WEB / "node_modules").exists():
            step(["npm", "install"], WEB)
        if not (ROOT / ".env").exists():
            shutil.copy(ROOT / ".env.example", ROOT / ".env")
            print("Made a .env file. Put your OpenAI key in it to get real captions.")

    if subprocess.run([PYTHON, "-m", "alembic", "upgrade", "head"], cwd=API, env=env).returncode:
        sys.exit("The database could not be prepared.")

    web = ["node", NEXT, "start" if e2e else "dev", "-p", str(web_port)]
    api = [str(PYTHON), "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1"]
    commands = {
        "API": ([*api, "--port", str(api_port), "--no-access-log"], API),
        "worker": ([str(PYTHON), "-m", "app.worker"], API),
        "web": ([*web, "-H", "localhost"], WEB),
    }
    running: dict[str, subprocess.Popen[bytes]] = {}
    try:
        for name, (command, folder) in commands.items():
            running[name] = subprocess.Popen(command, cwd=folder, env=env)
            if name == "API":
                wait_for(f"http://127.0.0.1:{api_port}/api/status", running[name])
        print(f"\nOpen http://localhost:{web_port}   (Ctrl+C stops everything)\n", flush=True)
        while True:
            for name, process in running.items():
                if process.poll() is not None:
                    sys.exit(f"The {name} stopped, so everything was stopped. See the text above.")
            time.sleep(0.5)
    except KeyboardInterrupt:
        pass
    finally:
        for process in running.values():
            stop(process)


if __name__ == "__main__":
    main()
