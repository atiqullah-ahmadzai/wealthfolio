import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ShieldCheck, Download, ArrowLeft, Loader2 } from "lucide-react";
import { getSharedStudioApp, importSharedStudioApp } from "../api";
import { StudioSandboxFrame } from "../runtime/studio-sandbox-frame";
import { parseLayoutAndTheme } from "../runtime/studio-layout-codec";
import { notifyStudioAppsChanged } from "../studio-events";
import type { StudioAppShareRecord } from "../types";

export default function SharedStudioAppPage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [share, setShare] = useState<StudioAppShareRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    void (async () => {
      try {
        const record = await getSharedStudioApp(token);
        setShare(record);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Shared app not found");
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  const handleSaveToStudio = async () => {
    if (!share) return;
    setSaving(true);
    try {
      const created = await importSharedStudioApp({
        name: share.snapshotName,
        description: share.snapshotDescription,
        layoutPreset: null,
        code: share.snapshotCode,
        layoutJson: share.snapshotLayoutJson,
      });
      notifyStudioAppsChanged();
      navigate(`/studio/apps/${created.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save shared app");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-1rem)] flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Loading shared app...
      </div>
    );
  }

  if (error || !share) {
    return (
      <div className="h-[calc(100vh-1rem)] flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm font-medium text-destructive">{error ?? "Shared app not found"}</p>
        <button
          type="button"
          onClick={() => navigate("/studio")}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs hover:bg-muted cursor-pointer"
        >
          <ArrowLeft className="size-3.5" />
          Back to App Studio
        </button>
      </div>
    );
  }

  const parsedLayout = parseLayoutAndTheme(share.snapshotLayoutJson);

  return (
    <div className="flex flex-col h-[calc(100vh-1rem)] bg-background">
      <header className="h-14 shrink-0 border-b border-border px-4 flex items-center justify-between gap-3 bg-card/40">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => navigate("/studio")}
            className="p-1.5 rounded-md border border-border hover:bg-muted cursor-pointer"
          >
            <ArrowLeft className="size-3.5" />
          </button>
          <div className="min-w-0">
            <h1 className="text-sm font-semibold truncate">{share.snapshotName}</h1>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="size-3.5 shrink-0" />
              <span className="truncate">
                Shared layout & logic only — running live on your own portfolio data
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveToStudio()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer shrink-0"
        >
          {saving ? <Loader2 className="size-3.5 animate-spin" /> : <Download className="size-3.5" />}
          Save to My Studio
        </button>
      </header>

      <div className="flex-1 overflow-hidden">
        <StudioSandboxFrame
          code={share.snapshotCode}
          layout={parsedLayout.items}
          themeOverride={parsedLayout.theme ?? null}
          editLayout={false}
        />
      </div>
    </div>
  );
}
