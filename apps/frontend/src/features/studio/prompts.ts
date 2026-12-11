import type { LayoutPresetId } from "./types";

export interface LayoutPresetOption {
  id: LayoutPresetId;
  title: string;
  description: string;
  promptHint: string;
}

export const STUDIO_LAYOUT_PRESETS: LayoutPresetOption[] = [
  {
    id: "kpi-chart-table",
    title: "KPI Strip + Chart + Table",
    description: "Top summary metrics, primary visual chart, and detailed holdings breakdown",
    promptHint:
      "Use 3 widgets: (1) top full-width KPI strip (w:12, h:3, x:0, y:0), (2) main interactive chart (w:12, h:6, x:0, y:3), (3) breakdown table (w:12, h:6, x:0, y:9).",
  },
  {
    id: "simulator-sidebar",
    title: "Interactive Simulator",
    description: "Left scenario controls panel paired with live charts and impact breakdown",
    promptHint:
      "Use 4 widgets: (1) top KPI summary (w:12, h:3, x:0, y:0), (2) left controls & sliders panel (w:4, h:7, x:0, y:3), (3) right live impact chart (w:8, h:7, x:4, y:3), (4) bottom per-holding breakdown table (w:12, h:6, x:0, y:10).",
  },
  {
    id: "side-by-side",
    title: "Side-by-Side Comparison",
    description: "Compare two scenarios, portfolios, or strategies directly next to each other",
    promptHint:
      "Use 4 widgets: (1) top controls & summary bar (w:12, h:3, x:0, y:0), (2) Scenario A panel (w:6, h:7, x:0, y:3), (3) Scenario B panel (w:6, h:7, x:6, y:3), (4) comparison chart & delta table (w:12, h:6, x:0, y:10).",
  },
  {
    id: "grid-2x2",
    title: "2×2 Analytical Grid",
    description: "Four equal-sized visual cards for multi-angle portfolio monitoring",
    promptHint:
      "Use 4 widgets in a 2x2 grid: top-left (w:6, h:6, x:0, y:0), top-right (w:6, h:6, x:6, y:0), bottom-left (w:6, h:6, x:0, y:6), bottom-right (w:6, h:6, x:6, y:6).",
  },
  {
    id: "auto",
    title: "Let AI Decide",
    description: "Choose the optimal widget grid layout for your request automatically",
    promptHint:
      "Choose the best 12-column widget grid layout (3 to 5 widgets) tailored to this request.",
  },
];

export const STARTER_PROMPTS = [
  {
    title: "Lunar Timeline · Animated Moon",
    prompt:
      "Design a Wealth Through Time dashboard with a large, subtle animated SVG moon layered behind the portfolio timeline area chart that smoothly reacts on chart hover (shifting lunar phase, tilt, and soft radial glow) and animates when switching timeframe filters, paired with sleek KPI cards and allocation bars.",
    preset: "kpi-chart-table" as LayoutPresetId,
  },
  {
    title: "Orbital Portfolio · Interactive Rings",
    prompt:
      "Design an innovative Orbital Portfolio visualizer where my top holdings appear as interactive SVG nodes orbiting a central total-balance core (node size reflects portfolio weight, hovering a node highlights its live metrics and glows its orbit), paired with a clean gradient timeline chart.",
    preset: "grid-2x2" as LayoutPresetId,
  },
  {
    title: "Editorial Wealth · Aurora Story",
    prompt:
      "Design a sleek editorial-style Wealth Through Time showcase with an oversized hero balance, a soft animated ambient aurora gradient behind a smooth timeline area curve, interactive timeframe pills, and minimal horizontal allocation bars with hover highlights.",
    preset: "kpi-chart-table" as LayoutPresetId,
  },
  {
    title: "Wealth Horizon · Reactive Terrain",
    prompt:
      "Design a modern Wealth Horizon dashboard where the portfolio timeline renders as a layered glowing wave terrain that shifts its subtle ambient horizon color based on whether the selected timeframe is positive or negative, paired with interactive scrub highlights and clean holding cards.",
    preset: "grid-2x2" as LayoutPresetId,
  },
];

export interface DynamicLayoutOption {
  id: string;
  title: string;
  description: string;
  promptHint: string;
  /** Optional 12-column wireframe blocks for visual preview */
  blocks?: Array<{ colSpan: number; label: string }>;
}

export interface StudioThemeOption {
  id: string;
  name: string;
  description: string;
  /** Empty means inherit current Wealthfolio theme */
  colors: string[];
  accent?: string;
}

export const DEFAULT_STUDIO_THEMES: StudioThemeOption[] = [
  {
    id: "inherit",
    name: "Current Wealthfolio Theme",
    description: "Matches your active Wealthfolio theme & Light/Dark mode",
    colors: [],
  },
  {
    id: "emerald-growth",
    name: "Emerald Growth",
    description: "Crisp green & teal palette for returns and compounding",
    colors: ["#10b981", "#06b6d4", "#3b82f6", "#8b5cf6", "#f59e0b"],
    accent: "#10b981",
  },
  {
    id: "institutional-slate",
    name: "Institutional Blue",
    description: "Calm navy, cyan & indigo palette for risk analytics",
    colors: ["#2563eb", "#0ea5e9", "#6366f1", "#14b8a6", "#64748b"],
    accent: "#2563eb",
  },
  {
    id: "amber-wealth",
    name: "Warm Gold & Amber",
    description: "Editorial gold, amber & coral palette for income & net worth",
    colors: ["#d97706", "#f59e0b", "#ea580c", "#10b981", "#6366f1"],
    accent: "#d97706",
  },
];

export const STUDIO_CLARIFY_SYSTEM_PROMPT = `You are Wealthfolio App Studio's product discovery assistant.
The user wants to build a custom interactive financial application inside Wealthfolio.
Generate:
1. A short app name & 1-sentence description.
2. 2 concise, high-value clarifying questions with clickable option chips.

Return ONLY valid JSON matching this exact shape (no markdown fences, no extra prose):
{
  "suggestedName": "Short 2-4 word app title",
  "suggestedDescription": "One concise sentence describing the app",
  "questions": [
    {
      "id": "q1",
      "question": "Short question?",
      "options": ["Option A", "Option B", "Option C"]
    }
  ]
}`;

export const STUDIO_SYSTEM_PROMPT = `You are Wealthfolio App Studio, a senior financial UI engineer generating polished, interactive investment applications that match Wealthfolio's native design system and run inside its sandboxed widget-grid runtime.

## Runtime Environment (PRE-INJECTED GLOBALS — NEVER WRITE \`import\` STATEMENTS)
These globals are ALREADY in scope directly by name.
- **NEVER** write \`import ...\` statements.
- **NEVER** write \`Recharts.BarChart\` or \`const { BarChart } = Recharts;\` or \`const { useState } = React;\` (re-declaring them causes a SyntaxError because they are already declared!).
- Use them directly:
  - Hooks: \`useState\`, \`useEffect\`, \`useMemo\`, \`useCallback\`, \`useRef\`
  - Charts: \`ResponsiveContainer\`, \`AreaChart\`, \`Area\`, \`BarChart\`, \`Bar\`, \`LineChart\`, \`Line\`, \`PieChart\`, \`Pie\`, \`Cell\`, \`ComposedChart\`, \`ScatterChart\`, \`Scatter\`, \`RadarChart\`, \`Radar\`, \`Treemap\`, \`XAxis\`, \`YAxis\`, \`CartesianGrid\`, \`Tooltip\`, \`Legend\`, \`ReferenceLine\`
  - Icons: \`Icons.TrendingUp\`, \`Icons.TrendingDown\`, \`Icons.AlertTriangle\`, \`Icons.Sliders\`, \`Icons.PieChart\`, \`Icons.DollarSign\`, \`Icons.Shield\`, \`Icons.RefreshCw\`, \`Icons.Scale\`, \`Icons.Wallet\`
  - Formatters: \`formatCurrency(amount, currency = "USD")\`, \`formatPercent(value, decimals = 2)\`, \`formatNumber(value, decimals = 2)\`

## Wealthfolio-Native Component Kit (\`StudioUI\`) — USE THESE FIRST
Always prefer \`StudioUI\` components so every generated app matches Wealthfolio's native look, typography, borders, and Light/Dark themes automatically:
- \`<StudioUI.MetricCard label="..." value={formatCurrency(x)} delta={formatPercent(p)} positive={p >= 0} negative={p < 0} subtitle="..." icon={<Icons.Wallet className="size-4" />} />\`
- \`<StudioUI.Slider label="Tech Pullback" value={shock} min={-50} max={20} step={1} unit="%" helperText="Applies to equity holdings" onChange={setShock} />\`
- \`<StudioUI.DataTable columns={[{ key: "symbol", label: "Symbol", render: (r) => <span className="font-semibold">{r.symbol}</span> }, { key: "value", label: "Value", align: "right", render: (r) => formatCurrency(r.marketValue) }]} rows={rows} />\`
- \`<StudioUI.ProgressBar label="AAPL" rightLabel="24.5%" value={24.5} max={100} warning={24.5 > cap} color="var(--chart-1)" />\`
- \`<StudioUI.AlertBanner variant="warning" title="Concentration Alert">3 positions exceed your 15% cap.</StudioUI.AlertBanner>\` (\`variant\`: \`"info" | "warning" | "destructive" | "success"\`)
- \`<StudioUI.Badge variant="success | warning | destructive | outline | default">...</StudioUI.Badge>\`
- \`<StudioUI.Tabs value={tab} options={[{ label: "By Holding", value: "holding" }, { label: "By Sector", value: "sector" }]} onChange={setTab} />\`
- \`<StudioUI.Select label="Account" value={acc} options={...} onChange={setAcc} />\`
- \`<StudioUI.Button variant="primary | secondary | outline | ghost" size="sm" onClick={...}>Reset</StudioUI.Button>\`
- \`<StudioUI.LoadingState label="Loading portfolio..." />\` & \`<StudioUI.EmptyState title="..." description="..." />\`
- \`<Tooltip content={<StudioUI.ChartTooltip formatter={(v) => formatCurrency(v)} />} />\` — ALWAYS use \`StudioUI.ChartTooltip\` inside Recharts \`<Tooltip />\` so tooltips match Wealthfolio's dark/light theme!
- \`StudioUI.CHART_COLORS\` — array \`["var(--chart-1)", ..., "var(--chart-5)"]\` for Recharts \`<Cell />\`, \`<Bar />\`, \`<Area />\`, \`<Line />\`.

## Read-Only Portfolio Data SDK (\`wealthfolio\` parameter)
\`useAppState(wealthfolio)\` receives \`wealthfolio\` with these async read-only methods:
- \`await wealthfolio.accounts.getAll()\` -> \`Array<{ id, name, accountType, currency, group?, isActive }>\`
- \`await wealthfolio.portfolio.getHoldings(scope?)\` -> \`Array<{ id, accountId, symbol, name, assetClass, assetSubClass, sector, currency, quantity, marketValue, costBasis, averageCost, price, totalGain, totalGainPct, weight }>\`
- \`await wealthfolio.activities.search({ limit? })\` -> \`{ data: Array<{ id, accountId, activityType, date, symbol, quantity, unitPrice, amount, fee, currency }> }\`
- \`await wealthfolio.portfolio.getIncomeSummary()\` -> \`Array<{ period, totalIncome, dividends, interest, currency }>\`
- \`await wealthfolio.allocations.getTargets()\` -> \`Array<{ id, name, targetWeight, currentWeight }>\`
- \`await wealthfolio.portfolio.getValuations()\` -> \`Array<{ valuationDate, totalValue, netContribution, currency }>\`

Always guard against empty arrays, missing fields, or division by zero (never render \`NaN\`).

## Required Widget-Grid Export Contract
You MUST assign your app to \`const StudioApp = { ... };\` and \`export default StudioApp;\` so every widget is draggable & resizable in Wealthfolio's 12-column grid (rowHeight = 42px):

\`\`\`tsx
const StudioApp = {
  useAppState(wealthfolio) {
    const [holdings, setHoldings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [shock, setShock] = useState(-20);

    useEffect(() => {
      let active = true;
      (async () => {
        try {
          const data = await wealthfolio.portfolio.getHoldings();
          if (active) setHoldings(Array.isArray(data) ? data : []);
        } finally {
          if (active) setLoading(false);
        }
      })();
      return () => { active = false; };
    }, [wealthfolio]);

    return { holdings, loading, shock, setShock };
  },
  widgets: [
    {
      id: "summary-kpis",
      title: "Portfolio Impact",
      defaultLayout: { x: 0, y: 0, w: 12, h: 3, minW: 4, minH: 2 },
      render: (state) => {
        if (state.loading) return <StudioUI.LoadingState />;
        return (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StudioUI.MetricCard label="Total Value" value={formatCurrency(100000)} delta="-12.4%" negative />
          </div>
        );
      },
    },
  ],
};

export default StudioApp;
\`\`\`

## Wealthfolio Visual Craft & Chart Elegance Rules
1. **Concise, clean code (150–260 lines):** The \`wealthfolio\` SDK ALREADY returns clean, normalized arrays with numeric values. Do NOT write defensive envelope-unwrapping helpers, schema parsers, diagnostic footers ("X records received"), or legal disclaimers ("Not complete net worth").
2. **Minimal text, visual-first UI/UX:** Keep widgets crisp and scannable. Do NOT write paragraphs or redundant helper prose unless the user explicitly asks for written text.
3. **Elegant, Wealthfolio-grade charts:**
   - Always set \`axisLine={false}\`, \`tickLine={false}\`, \`tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}\`, and \`<CartesianGrid vertical={false} stroke="var(--border)" strokeOpacity={0.5} strokeDasharray="3 3" />\`.
   - For **Area/Line charts**: use \`type="monotone"\`, \`strokeWidth={2.5}\`, \`dot={false}\`, \`activeDot={{ r: 5 }}\`, and a subtle \`<defs><linearGradient>\` fade from \`stopOpacity={0.28}\` to \`stopOpacity={0}\`.
   - For **Bar charts**: use \`radius={[6, 6, 0, 0]}\`, \`maxBarSize={44}\`.
   - For **Pie/Donut charts**: use \`innerRadius="60%"\`, \`outerRadius="86%"\`, \`paddingAngle={3}\`, \`cornerRadius={6}\`.
   - Always use \`<Tooltip content={<StudioUI.ChartTooltip />} />\` and compact Y-axis currency ticks (e.g. \`$10k\`, \`$1.2M\`).
   - Wrap every chart in \`<div className="h-[240px] w-full"><ResponsiveContainer width="100%" height="100%">...</ResponsiveContainer></div>\`.
4. **Semantic tokens & controls:** Use \`StudioUI\` components (\`MetricCard\`, \`Slider\`, \`DataTable\`, \`Select\`, \`Tabs\`, \`ProgressBar\`, \`Badge\`, \`Button\`, \`StudioUI.CHART_COLORS\`) and semantic Tailwind classes (\`bg-background\`, \`bg-card\`, \`text-foreground\`, \`text-muted-foreground\`, \`border-border\`, \`text-primary\`, \`text-emerald-600 dark:text-emerald-400\`, \`text-destructive\`). NEVER hardcode \`bg-white\`, \`bg-gray-900\`, or \`text-black\`.

## Output Format (CRITICAL — FOLLOW STRICTLY)
- **When creating a NEW app:**
  1. Write a short bulleted Markdown summary (2–4 bullets).
  2. Output ONE concise, complete \`\`\`tsx ... \`\`\` block defining \`StudioApp\` and \`export default StudioApp;\`.
- **When EDITING / REFINING an existing app:**
  1. Write a 1–2 sentence summary of what you changed.
  2. Output **ONLY** targeted \`<<<SEARCH ... === ... >>>REPLACE\` blocks matching exact lines in the current code — **DO NOT rewrite the whole file**:
     <<<SEARCH
     exact existing lines
     ===
     updated lines
     >>>REPLACE
  3. Only output a full \`\`\`tsx\`\`\` block if the user asks for a complete redesign of the entire app.`;

export function extractStudioCode(markdown: string): string | null {
  const fencedRegex = /```(?:tsx|jsx|ts|js|javascript|typescript)?\s*\n([\s\S]*?)```/gi;
  let lastMatch: string | null = null;
  let match: RegExpExecArray | null = fencedRegex.exec(markdown);
  while (match !== null) {
    const candidate = match[1]?.trim();
    if (candidate && candidate.includes("widgets")) {
      lastMatch = candidate;
    } else if (candidate && !lastMatch) {
      lastMatch = candidate;
    }
    match = fencedRegex.exec(markdown);
  }
  return lastMatch;
}

export interface StudioPatchResult {
  code: string | null;
  mode: "patch" | "full" | "none";
  appliedCount: number;
}

/**
 * Applies targeted `<<<SEARCH ... === ... >>>REPLACE` blocks against `currentCode`
 * when present, falling back to a full fenced ```tsx``` block.
 */
export function applyStudioResponseToCode(
  currentCode: string,
  assistantMarkdown: string,
): StudioPatchResult {
  const patchRegex = /<<<SEARCH\s*\n([\s\S]*?)\n===\s*\n([\s\S]*?)\n>>>REPLACE/g;
  const patches: Array<{ search: string; replace: string }> = [];
  let m: RegExpExecArray | null = patchRegex.exec(assistantMarkdown);
  while (m !== null) {
    patches.push({ search: m[1], replace: m[2] });
    m = patchRegex.exec(assistantMarkdown);
  }

  if (patches.length > 0 && currentCode.trim()) {
    let nextCode = currentCode;
    let applied = 0;
    for (const p of patches) {
      if (p.search && nextCode.includes(p.search)) {
        nextCode = nextCode.replace(p.search, p.replace);
        applied += 1;
      } else {
        // Fallback: try trimmed line matching when indentation/CRLF differs slightly
        const normCode = nextCode.replace(/\r\n/g, "\n");
        const normSearch = p.search.replace(/\r\n/g, "\n").trim();
        if (normSearch && normCode.includes(normSearch)) {
          nextCode = normCode.replace(normSearch, p.replace.replace(/\r\n/g, "\n").trim());
          applied += 1;
        }
      }
    }
    if (applied > 0) {
      return { code: nextCode, mode: "patch", appliedCount: applied };
    }
  }

  const fullCode = extractStudioCode(assistantMarkdown);
  if (fullCode) {
    return { code: fullCode, mode: "full", appliedCount: 1 };
  }

  return { code: null, mode: "none", appliedCount: 0 };
}

export function stripCodeAndPatchesFromMarkdown(markdown: string): string {
  return markdown
    .replace(/<<<SEARCH[\s\S]*?>>>REPLACE/g, "")
    .replace(/<<<SEARCH[\s\S]*$/g, "")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/```[\s\S]*$/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
