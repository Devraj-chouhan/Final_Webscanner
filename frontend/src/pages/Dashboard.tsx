import { useEffect, useRef, useState } from "react";
import { StatsCards } from "@/components/StatsCards";
import { ScanControls } from "@/components/ScanControls";
import { VulnerabilityCharts } from "@/components/VulnerabilityCharts";
import { LogViewer } from "@/components/LogViewer";
import { useToast } from "@/hooks/use-toast";
import { Progress } from "@/components/ui/progress";
import { startScan as apiStartScan, streamScan, stopScan as apiStopScan } from "@/lib/api";

interface LogEntry {
  id: number;
  timestamp: string;
  message: string;
  type: "info" | "success" | "warning" | "error";
}

const Dashboard = () => {
  const [isScanning, setIsScanning] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [logId, setLogId] = useState(0);
  const { toast } = useToast();
  const [scanId, setScanId] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ current: number; total: number; percent: number; tool?: string }>({ current: 0, total: 0, percent: 0 });
  const eventRef = useRef<EventSource | null>(null);

  const addLog = (message: string, type: LogEntry["type"] = "info") => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs((prev) => [...prev, { id: logId, timestamp, message, type }]);
    setLogId((prev) => prev + 1);
  };

  const beginStream = (id: string) => {
    // Close previous stream if any
    if (eventRef.current) {
      eventRef.current.close();
      eventRef.current = null;
    }
    const es = streamScan(id);
    eventRef.current = es;
    es.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === "log") {
          addLog(data.message, "info");
        } else if (data.type === "progress") {
          const { current, total, percent, tool } = data;
          setProgress({ current, total, percent, tool });
        } else if (data.type === "done") {
          setIsScanning(false);
          es.close();
          eventRef.current = null;
          toast({ title: "Scan Complete", description: "Scan finished." });
        }
      } catch (e) {
        // ignore malformed events
      }
    };
    es.onerror = () => {
      es.close();
      eventRef.current = null;
    };
  };

  const handleStartScan = (url: string, skipTools: string) => {
    (async () => {
      try {
        setLogs([]);
        setProgress({ current: 0, total: 0, percent: 0 });
        setIsScanning(true);
        addLog(`Starting scan for ${url}...`, "info");
        if (skipTools.trim()) addLog(`Skipping tools: ${skipTools}`, "info");
        const res = await apiStartScan(url, skipTools);
        setScanId(res.id);
        beginStream(res.id);
        toast({ title: "Scan Started", description: `Initiating security scan for ${url}` });
      } catch (e: any) {
        setIsScanning(false);
        toast({ title: "Failed to start scan", description: e?.message || String(e), variant: "destructive" });
      }
    })();
  };

  const handleStopScan = () => {
    (async () => {
      try {
        if (eventRef.current) {
          eventRef.current.close();
          eventRef.current = null;
        }
        if (scanId) await apiStopScan(scanId);
      } catch (_) {}
      setIsScanning(false);
      addLog("Scan stopped by user.", "warning");
      toast({ title: "Scan Stopped", description: "The security scan has been terminated.", variant: "destructive" });
    })();
  };

  const handleSkipScan = () => {
    addLog("Skipping current scan phase...", "info");
    toast({
      title: "Phase Skipped",
      description: "Moving to next scan phase.",
    });
  };

  useEffect(() => {
    return () => {
      if (eventRef.current) {
        eventRef.current.close();
        eventRef.current = null;
      }
    };
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">Monitor your web security scans and vulnerabilities</p>
      </div>

      <StatsCards totalScans={147} criticalIssues={12} resolvedIssues={98} activeScans={isScanning ? 1 : 0} />

      <div className="grid gap-6 lg:grid-cols-2">
        <ScanControls
          onStartScan={handleStartScan}
          onStopScan={handleStopScan}
          onSkipScan={handleSkipScan}
          isScanning={isScanning}
        />
        <div className="lg:row-span-2">
          <VulnerabilityCharts />
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">{progress.tool ? `Current: ${progress.tool}` : isScanning ? "Scanning..." : "Idle"}</span>
          <span className="text-sm text-muted-foreground">{progress.total ? `${progress.current}/${progress.total}` : ""} {progress.total ? `(${progress.percent.toFixed(1)}%)` : ""}</span>
        </div>
        <Progress value={progress.total ? progress.percent : (isScanning ? 5 : 0)} />
      </div>

      <LogViewer logs={logs} />
    </div>
  );
};

export default Dashboard;
