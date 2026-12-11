import React, {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createRoot } from "react-dom/client";
import { transform } from "sucrase";
import * as Recharts from "recharts";
import * as Icons from "lucide-react";
import GridLayout, { useContainerWidth, type Layout } from "react-grid-layout";
import "react-grid-layout/css/styles.css";
import "@/globals.css";
import { Card, CardContent, CardHeader, CardTitle } from "@wealthfolio/ui/components/ui/card";

import {
  StudioUI,
  formatCurrency,
  formatNumber,
  formatPercent,
} from "./studio-ui-kit";
import type { WidgetLayoutItem } from "../types";
import type { StudioThemeOption } from "../prompts";
import type { StudioThemePayload } from "./data-bridge";

interface StudioWidgetDef {
  id: string;
  title?: string;
  defaultLayout?: {
    x?: number;
    y?: number;
    w?: number;
    h?: number;
    minW?: number;
    minH?: number;
  };
  render: (state: unknown) => ReactNode;
}

interface CompiledStudioApp {
  useAppState?: (wealthfolio: unknown) => unknown;
  widgets: StudioWidgetDef[];
}

type PendingRpc = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
};

const pendingRpcMap = new Map<string, PendingRpc>();
let rpcCounter = 0;

function callHostRpc(method: string, args: unknown[] = []): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const id = `rpc_${++rpcCounter}_${Date.now()}`;
    const timer = window.setTimeout(() => {
      pendingRpcMap.delete(id);
      reject(new Error(`Studio data request timed out: ${method}`));
    }, 20000);

    pendingRpcMap.set(id, {
      resolve: (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      reject: (err) => {
        window.clearTimeout(timer);
        reject(err);
      },
    });

    window.parent.postMessage({ type: "STUDIO_RPC_REQUEST", id, method, args }, "*");
  });
}

function createWealthfolioSdk() {
  return {
    accounts: {
      getAll: () => callHostRpc("accounts.getAll"),
    },
    portfolio: {
      getHoldings: (scope?: string) => callHostRpc("portfolio.getHoldings", scope ? [scope] : []),
      getIncomeSummary: () => callHostRpc("portfolio.getIncomeSummary"),
      getValuations: () => callHostRpc("portfolio.getValuations"),
    },
    activities: {
      search: (filters?: Record<string, unknown>) =>
        callHostRpc("activities.search", filters ? [filters] : []),
    },
    allocations: {
      getTargets: () => callHostRpc("allocations.getTargets"),
    },
    meta: {
      getCapabilities: () => callHostRpc("meta.getCapabilities"),
    },
  };
}

function applyThemeTokens(
  theme: StudioThemePayload,
  themeOverride?: StudioThemeOption | null,
) {
  const root = document.documentElement;
  if (theme.isDark) {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  if (theme.dataTheme) {
    root.setAttribute("data-theme", theme.dataTheme);
  } else {
    root.removeAttribute("data-theme");
  }
  for (const [key, val] of Object.entries(theme.cssVars)) {
    root.style.setProperty(key, val);
  }

  // Force custom palette overrides when the user picked a non-default Studio theme
  if (themeOverride && themeOverride.id !== "inherit" && Array.isArray(themeOverride.colors)) {
    themeOverride.colors.slice(0, 5).forEach((color, idx) => {
      if (color) root.style.setProperty(`--chart-${idx + 1}`, color);
    });
    const accent = themeOverride.accent ?? themeOverride.colors[0];
    if (accent) {
      root.style.setProperty("--primary", accent);
      root.style.setProperty("--ring", accent);
      root.style.setProperty("--primary-foreground", "#ffffff");
    }
  }
}

function compileStudioCode(sourceCode: string): CompiledStudioApp {
  // Strip accidental import statements or redundant destructuring of pre-injected globals
  const sanitized = sourceCode
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^\s*import\s+["'][^"']+["'];?\s*$/gm, "")
    .replace(/^\s*(?:const|let|var)\s*\{[^}]*\}\s*=\s*(?:React|Recharts|StudioUI)\s*;?\s*$/gm, "")
    .replace(/export\s+default\s+/, "const __STUDIO_EXPORT__ = ");

  const { code: jsCode } = transform(sanitized, {
    transforms: ["typescript", "jsx"],
    jsxRuntime: "classic",
    production: true,
  });

  const wrapped = `
    ${jsCode}
    if (typeof __STUDIO_EXPORT__ !== "undefined") return __STUDIO_EXPORT__;
    if (typeof StudioApp !== "undefined") return StudioApp;
    throw new Error("Generated code must define 'StudioApp' or 'export default StudioApp'.");
  `;

  const scopeKeys = [
    "React",
    "useState",
    "useEffect",
    "useMemo",
    "useCallback",
    "useRef",
    "Recharts",
    "ResponsiveContainer",
    "AreaChart",
    "Area",
    "BarChart",
    "Bar",
    "LineChart",
    "Line",
    "PieChart",
    "Pie",
    "Cell",
    "ComposedChart",
    "ScatterChart",
    "Scatter",
    "RadarChart",
    "Radar",
    "PolarGrid",
    "PolarAngleAxis",
    "PolarRadiusAxis",
    "RadialBarChart",
    "RadialBar",
    "Treemap",
    "XAxis",
    "YAxis",
    "CartesianGrid",
    "Tooltip",
    "Legend",
    "ReferenceLine",
    "Icons",
    "StudioUI",
    "formatCurrency",
    "formatPercent",
    "formatNumber",
  ];

  const scopeValues = [
    React,
    useState,
    useEffect,
    useMemo,
    useCallback,
    useRef,
    Recharts,
    Recharts.ResponsiveContainer,
    Recharts.AreaChart,
    Recharts.Area,
    Recharts.BarChart,
    Recharts.Bar,
    Recharts.LineChart,
    Recharts.Line,
    Recharts.PieChart,
    Recharts.Pie,
    Recharts.Cell,
    Recharts.ComposedChart,
    Recharts.ScatterChart,
    Recharts.Scatter,
    Recharts.RadarChart,
    Recharts.Radar,
    Recharts.PolarGrid,
    Recharts.PolarAngleAxis,
    Recharts.PolarRadiusAxis,
    Recharts.RadialBarChart,
    Recharts.RadialBar,
    Recharts.Treemap,
    Recharts.XAxis,
    Recharts.YAxis,
    Recharts.CartesianGrid,
    Recharts.Tooltip,
    Recharts.Legend,
    Recharts.ReferenceLine,
    Icons,
    StudioUI,
    formatCurrency,
    formatPercent,
    formatNumber,
  ];

  const fn = new Function(...scopeKeys, wrapped) as (...args: unknown[]) => unknown;
  const result = fn(...scopeValues) as CompiledStudioApp | React.ComponentType<{ wealthfolio: unknown }>;

  if (typeof result === "function") {
    // Fallback if model exported a single React component instead of widget-grid object
    const SingleComp = result;
    return {
      useAppState: (wf) => ({ wealthfolio: wf }),
      widgets: [
        {
          id: "main-app",
          title: "App View",
          defaultLayout: { x: 0, y: 0, w: 12, h: 12, minW: 4, minH: 4 },
          render: (s) => <SingleComp wealthfolio={(s as { wealthfolio: unknown }).wealthfolio} />,
        },
      ],
    };
  }

  if (!result || !Array.isArray(result.widgets) || result.widgets.length === 0) {
    throw new Error("Generated StudioApp must export a non-empty 'widgets' array.");
  }

  return result;
}

class SandboxErrorBoundary extends Component<
  { children: ReactNode; title?: string; onError: (msg: string) => void },
  { error: string | null }
> {
  constructor(props: { children: ReactNode; title?: string; onError: (msg: string) => void }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error: error.message || String(error) };
  }

  override componentDidCatch(error: Error) {
    this.props.onError(error.message || String(error));
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="h-full min-h-[120px] flex items-center justify-center p-4">
          <StudioUI.LoadingState label="Fixing widget..." />
        </div>
      );
    }
    return this.props.children;
  }
}

function buildEffectiveLayout(
  widgets: StudioWidgetDef[],
  savedLayout: WidgetLayoutItem[],
): WidgetLayoutItem[] {
  const savedMap = new Map(savedLayout.map((item) => [item.i, item]));
  let cursorY = 0;
  return widgets.map((w) => {
    const existing = savedMap.get(w.id);
    if (existing) return existing;
    const def = w.defaultLayout ?? {};
    const item: WidgetLayoutItem = {
      i: w.id,
      x: def.x ?? 0,
      y: def.y ?? cursorY,
      w: def.w ?? 12,
      h: def.h ?? 5,
      minW: def.minW ?? 3,
      minH: def.minH ?? 2,
    };
    cursorY = Math.max(cursorY, item.y + item.h);
    return item;
  });
}

function CompiledAppRunner({
  app,
  savedLayout,
  editLayout,
  onLayoutChange,
  onError,
}: {
  app: CompiledStudioApp;
  savedLayout: WidgetLayoutItem[];
  editLayout: boolean;
  onLayoutChange: (next: WidgetLayoutItem[]) => void;
  onError: (msg: string) => void;
}) {
  const sdk = useMemo(() => createWealthfolioSdk(), []);
  const state = app.useAppState ? app.useAppState(sdk) : {};
  const { width, containerRef, mounted } = useContainerWidth({ initialWidth: 960 });

  const initialLayout = useMemo(
    () => buildEffectiveLayout(app.widgets, savedLayout),
    [app.widgets, savedLayout],
  );
  const [currentLayout, setCurrentLayout] = useState<WidgetLayoutItem[]>(initialLayout);

  useEffect(() => {
    setCurrentLayout(initialLayout);
  }, [initialLayout]);

  const toNormalizedLayout = useCallback((nextLayout: Layout): WidgetLayoutItem[] => {
    return nextLayout.map((item) => ({
      i: item.i,
      x: item.x,
      y: item.y,
      w: item.w,
      h: item.h,
      minW: item.minW,
      minH: item.minH,
    }));
  }, []);

  const handleUserLayoutCommit = useCallback(
    (nextLayout: Layout) => {
      const normalized = toNormalizedLayout(nextLayout);
      setCurrentLayout(normalized);
      onLayoutChange(normalized);
    },
    [onLayoutChange, toNormalizedLayout],
  );

  return (
    <div ref={containerRef} className="w-full min-h-screen bg-background p-5 md:p-6">
      {mounted ? (
        <GridLayout
          width={Math.max(width - 48, 320)}
          layout={currentLayout}
          gridConfig={{ cols: 12, rowHeight: 48, margin: [20, 20], containerPadding: [0, 0] }}
          dragConfig={{ enabled: editLayout, handle: ".studio-widget-drag" }}
          resizeConfig={{
            enabled: editLayout,
            handles: ["n", "s", "e", "w", "ne", "nw", "se", "sw"],
          }}
          onDragStop={handleUserLayoutCommit}
          onResizeStop={handleUserLayoutCommit}
        >
          {app.widgets.map((widget) => (
            <div key={widget.id} className="h-full w-full overflow-visible">
              <Card
                className={`h-full w-full flex flex-col overflow-hidden transition-shadow ${
                  editLayout ? "ring-2 ring-primary/40 border-primary/50" : ""
                }`}
              >
                <CardHeader
                  className={`flex-row items-center justify-between space-y-0 px-6 pt-5 pb-3 shrink-0 ${
                    editLayout ? "studio-widget-drag cursor-grab active:cursor-grabbing" : ""
                  }`}
                >
                  <CardTitle className="truncate">{widget.title ?? widget.id}</CardTitle>
                  {editLayout ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-primary font-medium shrink-0">
                      <Icons.GripHorizontal className="size-3.5" />
                      Drag / Resize
                    </span>
                  ) : null}
                </CardHeader>
                <CardContent className="flex-1 overflow-auto px-6 pb-5 pt-1">
                  <SandboxErrorBoundary title={widget.title ?? widget.id} onError={onError}>
                    {widget.render(state)}
                  </SandboxErrorBoundary>
                </CardContent>
              </Card>
            </div>
          ))}
        </GridLayout>
      ) : null}
    </div>
  );
}

function SandboxShell() {
  const [code, setCode] = useState<string>("");
  const [savedLayout, setSavedLayout] = useState<WidgetLayoutItem[]>([]);
  const [editLayout, setEditLayout] = useState<boolean>(false);
  const [renderKey, setRenderKey] = useState<number>(0);
  const [compileError, setCompileError] = useState<string | null>(null);

  const reportError = useCallback((message: string) => {
    window.parent.postMessage({ type: "STUDIO_ERROR", message }, "*");
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as Record<string, unknown> | null;
      if (!data || typeof data !== "object") return;

      if (data.type === "STUDIO_RPC_RESPONSE") {
        const pending = pendingRpcMap.get(String(data.id));
        if (!pending) return;
        pendingRpcMap.delete(String(data.id));
        if (data.error) {
          pending.reject(new Error(String(data.error)));
        } else {
          pending.resolve(data.result);
        }
        return;
      }

      if (data.type === "STUDIO_THEME" && data.theme) {
        applyThemeTokens(
          data.theme as StudioThemePayload,
          (data.themeOverride as StudioThemeOption | null | undefined) ?? null,
        );
        return;
      }

      if (data.type === "STUDIO_RENDER") {
        if (data.theme) {
          applyThemeTokens(
            data.theme as StudioThemePayload,
            (data.themeOverride as StudioThemeOption | null | undefined) ?? null,
          );
        }
        setCode(String(data.code ?? ""));
        setSavedLayout(Array.isArray(data.layout) ? (data.layout as WidgetLayoutItem[]) : []);
        setEditLayout(Boolean(data.editLayout));
        setCompileError(null);
        setRenderKey((k) => k + 1);
        return;
      }

      if (data.type === "STUDIO_SET_EDIT_MODE") {
        setEditLayout(Boolean(data.editLayout));
        return;
      }

      if (data.type === "STUDIO_RESET_LAYOUT") {
        setSavedLayout([]);
        setRenderKey((k) => k + 1);
      }
    };

    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "STUDIO_READY" }, "*");
    return () => window.removeEventListener("message", onMessage);
  }, []);

  const compiled = useMemo(() => {
    if (!code.trim()) return null;
    try {
      const app = compileStudioCode(code);
      setCompileError(null);
      return app;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setCompileError(msg);
      reportError(msg);
      return null;
    }
  }, [code, reportError]);

  const handleLayoutChange = useCallback((nextLayout: WidgetLayoutItem[]) => {
    window.parent.postMessage({ type: "STUDIO_LAYOUT_CHANGE", layout: nextLayout }, "*");
  }, []);

  if (compileError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6">
        <StudioUI.LoadingState label="Fixing errors and rebuilding preview..." />
      </div>
    );
  }

  if (!compiled) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-6 text-xs text-muted-foreground">
        Ready to render your portfolio app...
      </div>
    );
  }

  return (
    <SandboxErrorBoundary key={renderKey} onError={reportError}>
      <CompiledAppRunner
        app={compiled}
        savedLayout={savedLayout}
        editLayout={editLayout}
        onLayoutChange={handleLayoutChange}
        onError={reportError}
      />
    </SandboxErrorBoundary>
  );
}

const rootEl = document.getElementById("studio-sandbox-root");
if (rootEl) {
  createRoot(rootEl).render(<SandboxShell />);
}
