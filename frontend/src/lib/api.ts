export const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000";

export async function startScan(target: string, skipTools: string) {
  const skip = skipTools
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const res = await fetch(`${API_BASE}/scan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ target, skip }),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Failed to start scan (${res.status})`);
  }
  return (await res.json()) as { id: string };
}

export function streamScan(id: string) {
  return new EventSource(`${API_BASE}/scan/stream?id=${encodeURIComponent(id)}`);
}

export async function stopScan(id: string) {
  const res = await fetch(`${API_BASE}/scan/stop`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id }),
  });
  if (!res.ok) throw new Error(`Failed to stop scan (${res.status})`);
  return res.json();
}

export async function listReports() {
  const res = await fetch(`${API_BASE}/reports`);
  if (!res.ok) throw new Error(`Failed to list reports`);
  return res.json() as Promise<{ files: { name: string; size: number; mtime: number }[] }>;
}

export function reportUrl(name: string) {
  return `${API_BASE}/reports/${encodeURIComponent(name)}`;
}
