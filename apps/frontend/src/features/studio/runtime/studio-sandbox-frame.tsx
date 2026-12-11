import { useEffect, useRef, useState } from "react";
import { collectWealthfolioThemeTokens, handleStudioRpc } from "./data-bridge";
import type { StudioThemeOption } from "../prompts";
import type { WidgetLayoutItem } from "../types";

interface StudioSandboxFrameProps {
  code: string;
  layout: WidgetLayoutItem[];
  themeOverride?: StudioThemeOption | null;
  editLayout: boolean;
  resetCounter?: number;
  appId?: string;
  onLayoutChange?: (nextLayout: WidgetLayoutItem[]) => void;
  onRuntimeError?: (error: string | null) => void;
  className?: string;
}

export function StudioSandboxFrame({
  code,
  layout,
  themeOverride = null,
  editLayout,
  resetCounter = 0,
  appId,
  onLayoutChange,
  onRuntimeError,
  className = "w-full h-full border-0",
}: StudioSandboxFrameProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [iframeReady, setIframeReady] = useState(false);

  // Keep latest callbacks in refs so message listener stays stable
  const onLayoutChangeRef = useRef(onLayoutChange);
  const onRuntimeErrorRef = useRef(onRuntimeError);
  onLayoutChangeRef.current = onLayoutChange;
  onRuntimeErrorRef.current = onRuntimeError;

  useEffect(() => {
    const onMessage = async (event: MessageEvent) => {
      const iframeWindow = iframeRef.current?.contentWindow;
      if (!iframeWindow || event.source !== iframeWindow) return;

      const data = event.data as Record<string, unknown> | null;
      if (!data || typeof data !== "object") return;

      if (data.type === "STUDIO_READY") {
        setIframeReady(true);
        return;
      }

      if (data.type === "STUDIO_ERROR") {
        onRuntimeErrorRef.current?.(String(data.message ?? "Unknown runtime error"));
        return;
      }

      if (data.type === "STUDIO_LAYOUT_CHANGE" && Array.isArray(data.layout)) {
        onLayoutChangeRef.current?.(data.layout as WidgetLayoutItem[]);
        return;
      }

      if (data.type === "STUDIO_RPC_REQUEST") {
        const id = String(data.id);
        const method = String(data.method);
        const args = Array.isArray(data.args) ? data.args : [];
        try {
          const result = await handleStudioRpc(method, args);
          iframeWindow.postMessage({ type: "STUDIO_RPC_RESPONSE", id, result }, "*");
        } catch (err) {
          iframeWindow.postMessage(
            {
              type: "STUDIO_RPC_RESPONSE",
              id,
              error: err instanceof Error ? err.message : String(err),
            },
            "*",
          );
        }
      }
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  // Push code + layout + theme into iframe whenever code changes or iframe becomes ready
  useEffect(() => {
    if (!iframeReady || !iframeRef.current?.contentWindow) return;
    onRuntimeErrorRef.current?.(null);
    iframeRef.current.contentWindow.postMessage(
      {
        type: "STUDIO_RENDER",
        code,
        layout,
        editLayout,
        theme: collectWealthfolioThemeTokens(),
        themeOverride,
      },
      "*",
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iframeReady, code, appId, resetCounter, themeOverride]);

  // Toggle drag/resize edit mode without re-mounting app state
  useEffect(() => {
    if (!iframeReady || !iframeRef.current?.contentWindow) return;
    iframeRef.current.contentWindow.postMessage(
      { type: "STUDIO_SET_EDIT_MODE", editLayout },
      "*",
    );
  }, [iframeReady, editLayout]);

  // Sync live Wealthfolio theme changes (Light/Dark toggle or theme switch)
  useEffect(() => {
    if (!iframeReady) return;
    const observer = new MutationObserver(() => {
      iframeRef.current?.contentWindow?.postMessage(
        {
          type: "STUDIO_THEME",
          theme: collectWealthfolioThemeTokens(),
          themeOverride,
        },
        "*",
      );
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme", "style"],
    });
    return () => observer.disconnect();
  }, [iframeReady, themeOverride]);

  return (
    <iframe
      ref={iframeRef}
      title="Wealthfolio App Studio Preview"
      src="/studio-sandbox.html"
      sandbox="allow-scripts"
      className={className}
    />
  );
}
