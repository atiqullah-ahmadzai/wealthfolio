import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Pencil, Share2, Loader2, ArrowLeft } from "lucide-react";
import { getStudioApp } from "../api";
import { StudioSandboxFrame } from "../runtime/studio-sandbox-frame";
import { parseLayoutAndTheme } from "../runtime/studio-layout-codec";
import { ShareAppModal } from "../components/share-app-modal";
import type { StudioAppRecord } from "../types";

export default function StudioAppViewPage() {
  const { appId } = useParams<{ appId: string }>();
  const navigate = useNavigate();

  const [app, setApp] = useState<StudioAppRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!appId) return;
    let active = true;
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const record = await getStudioApp(appId, { published: true });
        if (active) setApp(record);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : "App not found");
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [appId]);

  if (loading) {
    return (
      <div className="h-[calc(100vh-1rem)] flex items-center justify-center gap-2 text-xs text-muted-foreground">
        <Loader2 className="size-4 animate-spin" />
        Loading app...
      </div>
    );
  }

  if (error || !app) {
    return (
      <div className="h-[calc(100vh-1rem)] flex flex-col items-center justify-center gap-3 p-6">
        <p className="text-sm font-medium text-muted-foreground">{error ?? "App not found"}</p>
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

  const parsedLayout = parseLayoutAndTheme(app.layoutJson);

  return (
    <div className="flex flex-col h-[calc(100vh-1rem)] w-full bg-background overflow-hidden">
      <header className="h-14 shrink-0 border-b border-border px-6 flex items-center justify-between gap-4 bg-card/30">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-base font-semibold tracking-tight text-foreground truncate">
              {app.name}
            </h1>
            {app.publishedVersion ? (
              <span className="shrink-0 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-mono font-medium">
                {app.publishedVersion.replace(/\.tsx$/i, "")}
              </span>
            ) : null}
          </div>
          {app.description ? (
            <p className="text-xs text-muted-foreground truncate">{app.description}</p>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium text-foreground cursor-pointer"
          >
            <Share2 className="size-3.5" />
            Share
          </button>
          <button
            type="button"
            onClick={() => navigate(`/studio/apps/${app.id}`)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:opacity-90 text-xs font-medium cursor-pointer"
          >
            <Pencil className="size-3.5" />
            Edit in Studio
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden">
        <StudioSandboxFrame
          appId={app.id}
          code={app.code}
          layout={parsedLayout.items}
          themeOverride={parsedLayout.theme ?? null}
          editLayout={false}
        />
      </div>

      <ShareAppModal app={shareOpen ? app : null} onClose={() => setShareOpen(false)} />
    </div>
  );
}
