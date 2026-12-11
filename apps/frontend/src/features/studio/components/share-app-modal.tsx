import { useState } from "react";
import { Share2, Copy, Check, Download, ShieldCheck, X, Loader2 } from "lucide-react";
import { createStudioAppShare } from "../api";
import type { SharedAppBundle, StudioAppRecord } from "../types";

interface ShareAppModalProps {
  app: StudioAppRecord | null;
  onClose: () => void;
}

export function ShareAppModal({ app, onClose }: ShareAppModalProps) {
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!app) return null;

  const buildBundle = (): SharedAppBundle => ({
    format: "wealthfolio-studio-app-v1",
    name: app.name,
    description: app.description,
    layoutPreset: app.layoutPreset,
    code: app.code,
    layoutJson: app.layoutJson,
    exportedAt: new Date().toISOString(),
  });

  const handleGenerateLink = async () => {
    setLoading(true);
    setError(null);
    try {
      const share = await createStudioAppShare(app.id);
      const url = `${window.location.origin}/studio/shared/${share.shareToken}`;
      setShareUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create share link");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyJson = async () => {
    await navigator.clipboard.writeText(JSON.stringify(buildBundle(), null, 2));
    setCopiedJson(true);
    window.setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(buildBundle(), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${app.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.wfapp.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Share2 className="size-4 text-primary" />
            <h2 className="text-base font-semibold">Share "{app.name}"</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="size-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Privacy-safe sharing:</span> Only the app code and
              widget layout are shared—<strong>never your portfolio data</strong>. When opened by a
              colleague, it automatically loads their own portfolio data.
            </div>
          </div>

          {error ? (
            <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
              {error}
            </div>
          ) : null}

          <div className="space-y-2">
            <label className="text-xs font-medium text-muted-foreground">Shareable Link</label>
            {shareUrl ? (
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs font-medium cursor-pointer"
                >
                  {copiedLink ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                  {copiedLink ? "Copied" : "Copy"}
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleGenerateLink()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Share2 className="size-3.5" />}
                Create Share Link
              </button>
            )}
          </div>

          <div className="pt-2 border-t border-border space-y-2">
            <label className="text-xs font-medium text-muted-foreground">
              Export App Definition (.wfapp.json)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadJson}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium cursor-pointer"
              >
                <Download className="size-3.5" />
                Download .wfapp.json
              </button>
              <button
                type="button"
                onClick={() => void handleCopyJson()}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium cursor-pointer"
              >
                {copiedJson ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copiedJson ? "Copied JSON" : "Copy JSON"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
