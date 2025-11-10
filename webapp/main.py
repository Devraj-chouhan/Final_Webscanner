import asyncio
import json
import os
import re
import signal
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path
from typing import Dict, Optional

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse, FileResponse

ROOT = Path(__file__).resolve().parents[1]
RAPIDSCAN = ROOT / "rapidscan.py"
REPORT_DIR = ROOT

app = FastAPI(title="RapidScan Web Backend")

# Allow local dev frontends
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class ScanState:
    def __init__(self, proc: subprocess.Popen):
        self.proc = proc
        self.id = str(uuid.uuid4())
        self.logs = []  # list[str]
        self.progress_current: int = 0
        self.progress_total: Optional[int] = None
        self.current_tool: Optional[str] = None
        self.done = False
        self.lock = threading.Lock()

    def add_log(self, line: str):
        with self.lock:
            self.logs.append(line)

    def set_progress(self, cur: int, total: int, tool: Optional[str]):
        with self.lock:
            self.progress_current = cur
            self.progress_total = total
            self.current_tool = tool


ACTIVE: Dict[str, ScanState] = {}

DEPLOYING_RE = re.compile(r"Deploying\s+(\d+)\s*/\s*(\d+)\s*\|\s*(.*)")


def build_command(target: str, skip: Optional[list[str]] = None, nospinner: bool = True) -> list[str]:
    py = sys.executable or "python3"
    cmd = [py, str(RAPIDSCAN)]
    if nospinner:
        cmd.append("-n")
    if skip:
        for s in skip:
            s = s.strip()
            if s:
                cmd.extend(["-s", s])
    cmd.append(target)
    return cmd


def reader_thread(state: ScanState):
    proc = state.proc
    # Merge stderr into stdout
    with proc.stdout:  # type: ignore
        for raw in iter(proc.stdout.readline, b""):
            try:
                line = raw.decode(errors="ignore").rstrip("\n")
            except Exception:
                line = raw.decode("utf-8", errors="ignore").rstrip("\n")
            state.add_log(line)
            m = DEPLOYING_RE.search(line)
            if m:
                try:
                    cur = int(m.group(1))
                    total = int(m.group(2))
                except ValueError:
                    cur, total = 0, None  # type: ignore
                tool = m.group(3).strip()
                state.set_progress(cur, total or 0, tool)
    proc.wait()
    with state.lock:
        state.done = True


@app.post("/scan")
async def start_scan(payload: dict):
    target = payload.get("target", "").strip()
    if not target:
        raise HTTPException(400, "target is required")
    skip_raw = payload.get("skip", [])
    if isinstance(skip_raw, str):
        skip = [s.strip() for s in skip_raw.split(",") if s.strip()]
    elif isinstance(skip_raw, list):
        skip = [str(s).strip() for s in skip_raw if str(s).strip()]
    else:
        skip = []

    if not RAPIDSCAN.exists():
        raise HTTPException(500, f"rapidscan.py not found at {RAPIDSCAN}")

    cmd = build_command(target, skip=skip, nospinner=True)
    env = os.environ.copy()
    # Ensure consistent locale to simplify parsing
    env.setdefault("LC_ALL", "C")
    try:
        proc = subprocess.Popen(
            cmd,
            cwd=str(ROOT),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            bufsize=1,
        )
    except Exception as e:
        raise HTTPException(500, f"failed to start scan: {e}")

    state = ScanState(proc)
    ACTIVE[state.id] = state

    t = threading.Thread(target=reader_thread, args=(state,), daemon=True)
    t.start()

    return {"id": state.id}


@app.get("/scan/stream")
async def stream_scan(id: str):
    if id not in ACTIVE:
        raise HTTPException(404, "scan not found")
    state = ACTIVE[id]

    async def event_generator():
        last_index = 0
        while True:
            await asyncio.sleep(0.2)
            with state.lock:
                logs_snapshot = state.logs[last_index:]
                last_index = len(state.logs)
                done = state.done
                cur = state.progress_current
                total = state.progress_total or 0
                tool = state.current_tool

            for line in logs_snapshot:
                payload = json.dumps({"type": "log", "message": line})
                yield f"data: {payload}\n\n"

            if total:
                payload = json.dumps({
                    "type": "progress",
                    "current": cur,
                    "total": total,
                    "tool": tool,
                    "percent": round(cur * 100 / max(total, 1), 1),
                })
                yield f"data: {payload}\n\n"

            if done:
                yield f"data: {json.dumps({"type": "done"})}\n\n"
                break

        # small delay to ensure client receives all messages
        await asyncio.sleep(0.1)
        # cleanup
        ACTIVE.pop(id, None)

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.post("/scan/stop")
async def stop_scan(payload: dict):
    id = payload.get("id")
    if not id or id not in ACTIVE:
        raise HTTPException(404, "scan not found")
    state = ACTIVE[id]
    try:
        if state.proc.poll() is None:
            state.proc.terminate()
            try:
                state.proc.wait(timeout=3)
            except subprocess.TimeoutExpired:
                state.proc.kill()
    finally:
        with state.lock:
            state.done = True
    return {"status": "stopped"}


@app.get("/reports")
async def list_reports():
    files = []
    for p in REPORT_DIR.glob("rs.*.*"):
        if p.is_file():
            files.append({"name": p.name, "size": p.stat().st_size, "mtime": int(p.stat().st_mtime)})
    files.sort(key=lambda x: x["mtime"], reverse=True)
    return {"files": files}


@app.get("/reports/{name}")
async def download_report(name: str):
    safe = os.path.basename(name)
    path = REPORT_DIR / safe
    if not path.exists() or not path.is_file() or not safe.startswith("rs."):
        raise HTTPException(404, "report not found")
    return FileResponse(str(path), filename=safe)
