import React, { useEffect, useRef, useState } from "react";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Info,
  CheckCircle2,
  ChevronDown,
  Check,
} from "lucide-react";

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

export function formatCurrency(amount: number, currency = "USD"): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currency || "USD",
      maximumFractionDigits: Math.abs(safe) >= 1000 ? 0 : 2,
    }).format(safe);
  } catch {
    return `$${safe.toFixed(2)}`;
  }
}

export function formatPercent(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe >= 0 ? "+" : ""}${safe.toFixed(decimals)}%`;
}

export function formatNumber(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(undefined, {
    maximumFractionDigits: decimals,
  }).format(safe);
}

interface MetricCardProps {
  label: string;
  value: string | number;
  delta?: string;
  positive?: boolean;
  negative?: boolean;
  subtitle?: string;
  icon?: React.ReactNode;
}

export function MetricCard({
  label,
  value,
  delta,
  positive,
  negative,
  subtitle,
  icon,
}: MetricCardProps) {
  const deltaBadgeClass = positive
    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
    : negative
      ? "bg-destructive/15 text-destructive"
      : "bg-muted text-muted-foreground";

  return (
    <div className="rounded-(--card-radius) border border-(color:--card-border) bg-card p-4 flex flex-col justify-between gap-2 shadow-(--card-shadow)">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
        {icon ? <span className="text-muted-foreground shrink-0">{icon}</span> : null}
      </div>
      <div className="flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-2xl font-bold tracking-tight text-foreground tabular-nums">
          {value}
        </span>
        {delta ? (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${deltaBadgeClass}`}
          >
            {positive ? <TrendingUp className="size-3" /> : null}
            {negative ? <TrendingDown className="size-3" /> : null}
            {delta}
          </span>
        ) : null}
      </div>
      {subtitle ? <span className="text-xs text-muted-foreground">{subtitle}</span> : null}
    </div>
  );
}

interface SliderProps {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  helperText?: string;
  onChange: (value: number) => void;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  helperText,
  onChange,
}: SliderProps) {
  return (
    <div className="flex flex-col gap-1.5 rounded-lg border border-border/60 bg-muted/20 p-2.5">
      {label ? (
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-medium text-foreground">{label}</span>
          <span className="font-mono font-semibold tabular-nums text-primary bg-primary/10 px-2 py-0.5 rounded-md text-[11px]">
            {value > 0 && unit === "%" ? `+${value}` : value}
            {unit}
          </span>
        </div>
      ) : null}
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-primary cursor-pointer h-1.5 rounded-lg bg-muted"
      />
      <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
        <span>
          {min}
          {unit}
        </span>
        {helperText ? <span className="truncate px-1">{helperText}</span> : null}
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  );
}

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "destructive" | "outline";
}

export function Badge({ children, variant = "default" }: BadgeProps) {
  const styles: Record<NonNullable<BadgeProps["variant"]>, string> = {
    default: "bg-secondary text-secondary-foreground",
    success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20",
    warning: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/20",
    destructive: "bg-destructive/15 text-destructive border border-destructive/20",
    outline: "border border-border text-foreground",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${styles[variant]}`}
    >
      {children}
    </span>
  );
}

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "sm" | "md";
}

export function Button({
  variant = "primary",
  size = "sm",
  className = "",
  ...rest
}: ButtonProps) {
  const variants = {
    primary: "bg-primary text-primary-foreground hover:opacity-90 shadow-xs",
    secondary: "bg-secondary text-secondary-foreground hover:opacity-90",
    outline: "border border-border bg-background text-foreground hover:bg-muted",
    ghost: "text-foreground hover:bg-muted",
  };
  const sizes = {
    sm: "px-2.5 py-1.5 text-xs",
    md: "px-3.5 py-2 text-sm",
  };
  return (
    <button
      type="button"
      {...rest}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 cursor-pointer ${variants[variant]} ${sizes[size]} ${className}`}
    />
  );
}

interface SelectProps {
  label?: string;
  value: string;
  options: Array<{ label: string; value: string }>;
  onChange: (value: string) => void;
}

export function Select({ label, value, options, onChange }: SelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      {label ? <span className="text-xs font-medium text-muted-foreground">{label}</span> : null}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center justify-between gap-2 rounded-lg border border-(color:--card-border) bg-card px-3 py-2 text-xs font-medium text-foreground shadow-xs hover:bg-muted/50 focus:outline-none focus:ring-2 focus:ring-ring/40 transition-colors cursor-pointer min-w-[140px]"
      >
        <span className="truncate">{selected?.label ?? "Select..."}</span>
        <ChevronDown
          className={`size-3.5 text-muted-foreground shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open ? (
        <div className="absolute top-full left-0 right-0 mt-1 z-50 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg p-1 max-h-56 overflow-y-auto">
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs text-left transition-colors cursor-pointer ${
                  active
                    ? "bg-accent text-accent-foreground font-medium"
                    : "hover:bg-muted/70 text-foreground"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active ? <Check className="size-3.5 text-primary shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

interface TabsProps {
  value: string;
  options: Array<{ label: string; value: string }>;
  onChange: (value: string) => void;
}

export function Tabs({ value, options, onChange }: TabsProps) {
  return (
    <div className="inline-flex rounded-lg bg-muted/70 p-0.5 border border-border">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
              active
                ? "bg-card text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface ProgressBarProps {
  value: number;
  max?: number;
  label?: string;
  rightLabel?: string;
  color?: string;
  warning?: boolean;
}

export function ProgressBar({
  value,
  max = 100,
  label,
  rightLabel,
  color,
  warning,
}: ProgressBarProps) {
  const pct = Math.min(100, Math.max(0, max > 0 ? (value / max) * 100 : 0));
  return (
    <div className="space-y-1">
      {label || rightLabel ? (
        <div className="flex items-center justify-between text-xs gap-2">
          <span className="font-medium text-foreground truncate">{label}</span>
          <span className="font-mono tabular-nums text-muted-foreground shrink-0">
            {rightLabel}
          </span>
        </div>
      ) : null}
      <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
        <div
          className={`h-full rounded-full transition-all ${
            warning ? "bg-destructive" : "bg-primary"
          }`}
          style={{
            width: `${pct}%`,
            backgroundColor: !warning && color ? color : undefined,
          }}
        />
      </div>
    </div>
  );
}

interface AlertBannerProps {
  variant?: "info" | "warning" | "destructive" | "success";
  title?: string;
  children: React.ReactNode;
}

export function AlertBanner({ variant = "info", title, children }: AlertBannerProps) {
  const styles = {
    info: "border-border bg-muted/40 text-foreground",
    warning: "border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300",
    destructive: "border-destructive/30 bg-destructive/10 text-destructive",
    success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  };
  const Icon =
    variant === "warning" || variant === "destructive"
      ? AlertTriangle
      : variant === "success"
        ? CheckCircle2
        : Info;

  return (
    <div className={`rounded-xl border p-3 text-xs flex items-start gap-2.5 ${styles[variant]}`}>
      <Icon className="size-4 shrink-0 mt-0.5" />
      <div className="space-y-0.5 min-w-0">
        {title ? <div className="font-semibold">{title}</div> : null}
        <div className="opacity-90 leading-relaxed">{children}</div>
      </div>
    </div>
  );
}

interface DataTableColumn<T> {
  key: string;
  label: string;
  align?: "left" | "right";
  render?: (row: T) => React.ReactNode;
}

interface DataTableProps<T extends Record<string, unknown>> {
  columns: Array<DataTableColumn<T>>;
  rows: T[];
  emptyMessage?: string;
}

export function DataTable<T extends Record<string, unknown>>({
  columns,
  rows,
  emptyMessage = "No rows to display",
}: DataTableProps<T>) {
  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyMessage} />;
  }
  return (
    <div className="w-full overflow-x-auto rounded-lg border border-border/70">
      <table className="w-full text-xs border-collapse">
        <thead>
          <tr className="border-b border-border bg-muted/40">
            {columns.map((col) => (
              <th
                key={col.key}
                className={`px-3 py-2 font-medium text-[11px] uppercase tracking-wider text-muted-foreground whitespace-nowrap ${
                  col.align === "right" ? "text-right" : "text-left"
                }`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60">
          {rows.map((row, idx) => (
            <tr key={String(row.id ?? row.symbol ?? idx)} className="hover:bg-muted/30 transition-colors">
              {columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-3 py-2 whitespace-nowrap ${
                    col.align === "right" ? "text-right tabular-nums font-mono" : "text-left"
                  }`}
                >
                  {col.render ? col.render(row) : String(row[col.key] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Wealthfolio-themed Recharts Tooltip content component */
export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  formatter?: (val: number, name: string) => string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-border bg-popover text-popover-foreground shadow-lg px-3 py-2 text-xs space-y-1">
      {label ? <div className="font-semibold text-foreground">{label}</div> : null}
      {payload.map((entry, idx) => {
        const val = Number(entry.value ?? 0);
        const name = String(entry.name ?? "Value");
        return (
          <div key={idx} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span
                className="size-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color ?? "var(--chart-1)" }}
              />
              {name}
            </span>
            <span className="font-mono font-semibold tabular-nums text-foreground">
              {formatter ? formatter(val, name) : formatCurrency(val)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function LoadingState({ label = "Loading portfolio data..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
      <span className="inline-block size-3.5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
      <span>{label}</span>
    </div>
  );
}

export function EmptyState({
  title = "No data available",
  description,
}: {
  title?: string;
  description?: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center gap-1">
      <p className="text-sm font-medium text-foreground">{title}</p>
      {description ? <p className="text-xs text-muted-foreground">{description}</p> : null}
    </div>
  );
}

export const StudioUI = {
  MetricCard,
  Slider,
  Badge,
  Button,
  Select,
  Tabs,
  ProgressBar,
  AlertBanner,
  DataTable,
  ChartTooltip,
  LoadingState,
  EmptyState,
  CHART_COLORS,
};
