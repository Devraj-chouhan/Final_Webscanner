import { useState } from "react";
import { Play, SkipForward, Square } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";

interface ScanControlsProps {
  onStartScan: (url: string, skipTools: string) => void;
  onStopScan: () => void;
  onSkipScan: () => void;
  isScanning: boolean;
}

export function ScanControls({ onStartScan, onStopScan, onSkipScan, isScanning }: ScanControlsProps) {
  const [targetUrl, setTargetUrl] = useState("");
  const [skipTools, setSkipTools] = useState("");

  const handleStart = () => {
    if (targetUrl.trim()) {
      onStartScan(targetUrl, skipTools);
    }
  };

  return (
    <Card className="border-border">
      <CardHeader>
        <CardTitle>Scan Configuration</CardTitle>
        <CardDescription>Configure your web security scan parameters</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="target-url">Target URL or Domain</Label>
          <Input
            id="target-url"
            placeholder="https://example.com"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            disabled={isScanning}
            className="bg-background"
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="skip-tools">Skip Tools (comma-separated)</Label>
          <Textarea
            id="skip-tools"
            placeholder="tool1, tool2, tool3"
            value={skipTools}
            onChange={(e) => setSkipTools(e.target.value)}
            disabled={isScanning}
            className="bg-background min-h-[80px]"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <Button
            onClick={handleStart}
            disabled={!targetUrl.trim() || isScanning}
            className="flex-1"
          >
            <Play className="mr-2 h-4 w-4" />
            Start Scan
          </Button>
          <Button
            variant="outline"
            onClick={onSkipScan}
            disabled={!isScanning}
          >
            <SkipForward className="mr-2 h-4 w-4" />
            Skip
          </Button>
          <Button
            variant="destructive"
            onClick={onStopScan}
            disabled={!isScanning}
          >
            <Square className="mr-2 h-4 w-4" />
            Stop
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
