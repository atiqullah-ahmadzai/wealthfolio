import type { StudioThemeOption } from "../prompts";
import type { WidgetLayoutItem } from "../types";

export interface StoredLayoutPayload {
  items: WidgetLayoutItem[];
  theme?: StudioThemeOption | null;
}

/**
 * Backward-compatible parser for `studio_apps.layout_json`.
 * Supports both legacy `WidgetLayoutItem[]` and `{ items, theme }`.
 */
export function parseLayoutAndTheme(raw: string | null | undefined): StoredLayoutPayload {
  if (!raw) return { items: [], theme: null };
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return { items: parsed as WidgetLayoutItem[], theme: null };
    }
    if (parsed && typeof parsed === "object") {
      const obj = parsed as { items?: unknown; theme?: StudioThemeOption | null };
      return {
        items: Array.isArray(obj.items) ? (obj.items as WidgetLayoutItem[]) : [],
        theme: obj.theme ?? null,
      };
    }
  } catch {
    // ignore malformed JSON
  }
  return { items: [], theme: null };
}

export function serializeLayoutAndTheme(
  items: WidgetLayoutItem[],
  theme?: StudioThemeOption | null,
): string {
  if (!theme || theme.id === "inherit" || theme.colors.length === 0) {
    return JSON.stringify(items);
  }
  return JSON.stringify({ items, theme });
}
