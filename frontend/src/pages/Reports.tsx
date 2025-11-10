import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { listReports, reportUrl } from "@/lib/api";

const Reports = () => {
  const [files, setFiles] = useState<{ name: string; size: number; mtime: number }[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      try {
        const res = await listReports();
        setFiles(res.files);
      } catch (_) {
        setFiles([]);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "Critical":
        return "bg-destructive text-destructive-foreground";
      case "High":
        return "bg-warning text-warning-foreground";
      case "Medium":
        return "bg-accent text-accent-foreground";
      default:
        return "bg-muted text-muted-foreground";
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
        <p className="text-muted-foreground">View and download your security scan reports</p>
      </div>

      <div className="grid gap-4">
        {loading && <p className="text-sm text-muted-foreground">Loading...</p>}
        {!loading && files.length === 0 && (
          <p className="text-sm text-muted-foreground">No reports yet. Run a scan to generate reports.</p>
        )}
        {files.map((f) => (
          <Card key={f.name} className="border-border">
            <CardHeader>
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-4">
                  <div className="p-2 bg-primary/10 rounded-lg">
                    <FileText className="h-6 w-6 text-primary" />
                  </div>
                  <div>
                    <CardTitle className="text-lg">{f.name}</CardTitle>
                    <CardDescription className="mt-1">{new Date(f.mtime * 1000).toLocaleString()} • {(f.size/1024).toFixed(1)} KB</CardDescription>
                  </div>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <a href={reportUrl(f.name)} download>
                    <Download className="mr-2 h-4 w-4" />
                    Download
                  </a>
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                <Badge variant="secondary">Report</Badge>
                <span>{f.name.startsWith("rs.vul.") ? "Vulnerability report" : f.name.startsWith("rs.dbg.") ? "Debug log" : "Report file"}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
};

export default Reports;
