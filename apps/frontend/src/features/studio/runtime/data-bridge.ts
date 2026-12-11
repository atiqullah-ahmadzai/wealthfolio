import {
  getAccounts,
  getActivities,
  getHistoricalValuations,
  getHoldings,
  getIncomeSummary,
  listAllocationTargets,
} from "@/adapters";

export interface StudioThemePayload {
  isDark: boolean;
  dataTheme: string | null;
  cssVars: Record<string, string>;
}

const THEME_CSS_VARS = [
  "--background",
  "--foreground",
  "--card",
  "--card-foreground",
  "--card-border",
  "--card-radius",
  "--card-shadow",
  "--card-title-size",
  "--card-title-tracking",
  "--card-title-case",
  "--popover",
  "--popover-foreground",
  "--primary",
  "--primary-foreground",
  "--secondary",
  "--secondary-foreground",
  "--muted",
  "--muted-foreground",
  "--accent",
  "--accent-foreground",
  "--destructive",
  "--destructive-foreground",
  "--success",
  "--warning",
  "--border",
  "--input",
  "--ring",
  "--radius",
  "--chart-1",
  "--chart-2",
  "--chart-3",
  "--chart-4",
  "--chart-5",
  "--font-sans",
  "--font-serif",
  "--font-mono",
  "--font-heading",
];

export function collectWealthfolioThemeTokens(): StudioThemePayload {
  const root = document.documentElement;
  const computed = getComputedStyle(root);
  const cssVars: Record<string, string> = {};
  for (const name of THEME_CSS_VARS) {
    const val = computed.getPropertyValue(name).trim();
    if (val) cssVars[name] = val;
  }
  return {
    isDark: root.classList.contains("dark"),
    dataTheme: root.getAttribute("data-theme"),
    cssVars,
  };
}

function readMonetary(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }
  if (val && typeof val === "object") {
    const obj = val as { base?: number | null; local?: number | null };
    const candidate = obj.base ?? obj.local ?? 0;
    return typeof candidate === "number" && Number.isFinite(candidate) ? candidate : 0;
  }
  return 0;
}

function normalizeHolding(h: Record<string, unknown>, totalPortfolioValue: number) {
  const instrument = (h.instrument ?? {}) as Record<string, unknown>;
  const classifications = (instrument.classifications ?? {}) as Record<string, unknown>;
  const sectors = Array.isArray(classifications.sectors)
    ? (classifications.sectors as Array<{ name?: string }>)
    : [];

  const isCash = String(h.holdingType ?? "").toLowerCase() === "cash";
  const marketValue = readMonetary(h.marketValue);
  const costBasis = readMonetary(h.costBasis);
  const quantity = Number(h.quantity ?? 0) || 0;
  const price =
    typeof h.price === "number" && Number.isFinite(h.price)
      ? h.price
      : quantity > 0
        ? marketValue / quantity
        : 0;

  const rawTotalGain = h.totalGain != null ? readMonetary(h.totalGain) : marketValue - costBasis;
  const totalGain = Number.isFinite(rawTotalGain) ? rawTotalGain : 0;
  const totalGainPct = costBasis > 0 ? (totalGain / costBasis) * 100 : 0;
  const unrealizedGain =
    h.unrealizedGain != null ? readMonetary(h.unrealizedGain) : marketValue - costBasis;
  const income = readMonetary(h.income);
  const dayChange = readMonetary(h.dayChange);
  const weight = totalPortfolioValue > 0 ? (marketValue / totalPortfolioValue) * 100 : 0;

  const currency = String(h.baseCurrency ?? h.localCurrency ?? instrument.currency ?? "USD");
  const symbol = isCash
    ? `$CASH (${String(h.localCurrency ?? currency)})`
    : String(instrument.symbol ?? h.symbol ?? "UNKNOWN");
  const name = isCash
    ? `Cash (${String(h.localCurrency ?? currency)})`
    : String(instrument.name ?? instrument.symbol ?? h.name ?? symbol);

  return {
    id: String(h.id ?? symbol),
    accountId: String(h.accountId ?? ""),
    symbol,
    name,
    assetClass: isCash
      ? "CASH"
      : String(instrument.instrumentType ?? h.holdingType ?? "EQUITY").toUpperCase(),
    assetSubClass: String(
      (classifications.assetClass as { name?: string } | undefined)?.name ?? "",
    ),
    sector: isCash ? "Cash" : String(sectors[0]?.name ?? "Unclassified"),
    currency,
    quantity,
    marketValue,
    costBasis,
    averageCost: quantity > 0 ? costBasis / quantity : 0,
    price,
    totalGain,
    totalGainPct,
    unrealizedGain,
    income,
    dayChange,
    weight,
  };
}

export async function handleStudioRpc(method: string, args: unknown[] = []): Promise<unknown> {
  switch (method) {
    case "accounts.getAll": {
      return await getAccounts(false);
    }

    case "portfolio.getHoldings": {
      const accountId = typeof args[0] === "string" && args[0] !== "TOTAL" ? args[0] : undefined;
      const scope = accountId
        ? ({ type: "account", accountId } as const)
        : ({ type: "all" } as const);
      const raw = await getHoldings(scope);
      const openHoldings = (Array.isArray(raw) ? raw : []).filter(
        (item) => !(item as unknown as Record<string, unknown>).isClosed,
      );
      const totalValue = openHoldings.reduce((acc, item) => {
        const rec = item as unknown as Record<string, unknown>;
        return acc + readMonetary(rec.marketValue);
      }, 0);
      return openHoldings.map((item) =>
        normalizeHolding(item as unknown as Record<string, unknown>, totalValue),
      );
    }

    case "activities.search": {
      const filters = (args[0] ?? {}) as { accountId?: string; limit?: number };
      const all = await getActivities(filters.accountId);
      const limit = typeof filters.limit === "number" && filters.limit > 0 ? filters.limit : 200;
      return {
        data: (Array.isArray(all) ? all : []).slice(0, limit),
        total: Array.isArray(all) ? all.length : 0,
      };
    }

    case "portfolio.getIncomeSummary": {
      return await getIncomeSummary({ type: "all" });
    }

    case "allocations.getTargets": {
      return await listAllocationTargets();
    }

    case "portfolio.getValuations": {
      const accountId = typeof args[0] === "string" && args[0] !== "TOTAL" ? args[0] : undefined;
      const scope = accountId
        ? ({ type: "account", accountId } as const)
        : ({ type: "all" } as const);
      const raw = await getHistoricalValuations(scope);
      const arr = Array.isArray(raw) ? raw : [];
      return arr
        .map((row) => {
          const r = row as unknown as Record<string, unknown>;
          return {
            valuationDate: String(r.valuationDate ?? r.date ?? ""),
            totalValue: Number(r.totalValue ?? 0) || 0,
            netContribution: Number(r.netContribution ?? 0) || 0,
            currency: String(r.baseCurrency ?? r.accountCurrency ?? r.currency ?? "USD"),
          };
        })
        .filter((r) => r.valuationDate.length > 0)
        .sort((a, b) => a.valuationDate.localeCompare(b.valuationDate));
    }

    case "meta.getCapabilities": {
      return {
        readOnly: true,
        methods: [
          "accounts.getAll",
          "portfolio.getHoldings",
          "activities.search",
          "portfolio.getIncomeSummary",
          "allocations.getTargets",
          "portfolio.getValuations",
        ],
      };
    }

    default:
      throw new Error(`Unsupported read-only Studio SDK method: ${method}`);
  }
}
