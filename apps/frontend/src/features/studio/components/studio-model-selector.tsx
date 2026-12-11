import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Check, ChevronDown, Settings } from "lucide-react";
import { listAiModels } from "@/adapters";
import { useAiProviders } from "@/features/ai-assistant/hooks/use-ai-providers";

export interface StudioModelSelection {
  provider: string;
  model: string;
}

export const STUDIO_MODEL_STORAGE_KEY = "wf.studio.model-selection.v3";

export function readStoredStudioModel(): StudioModelSelection | null {
  try {
    const raw = window.localStorage.getItem(STUDIO_MODEL_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudioModelSelection>;
      if (parsed.provider && parsed.model) {
        return { provider: parsed.provider, model: parsed.model };
      }
    }
    const chatRaw = window.localStorage.getItem("chat_selected_model");
    if (chatRaw) {
      const chatParsed = JSON.parse(chatRaw) as { providerId?: string; modelId?: string };
      if (chatParsed.providerId && chatParsed.modelId) {
        return { provider: chatParsed.providerId, model: chatParsed.modelId };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

export function writeStoredStudioModel(selection: StudioModelSelection) {
  try {
    window.localStorage.setItem(STUDIO_MODEL_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // ignore
  }
}

interface ThemedDropdownProps {
  ariaLabel: string;
  value: string;
  options: Array<{ id: string; label: string }>;
  onChange: (id: string) => void;
  buttonClassName?: string;
  menuWidthClassName?: string;
}

function ThemedDropdown({
  ariaLabel,
  value,
  options,
  onChange,
  buttonClassName = "",
  menuWidthClassName = "min-w-[180px]",
}: ThemedDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.id === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={`relative ${buttonClassName}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => setOpen((o) => !o)}
        className="w-full inline-flex items-center justify-between gap-1.5 rounded-lg border border-(color:--card-border) bg-card px-2.5 py-1.5 text-[11px] font-medium text-foreground shadow-xs hover:bg-muted/60 focus:outline-none focus:ring-2 focus:ring-ring/40 transition-colors cursor-pointer"
      >
        <span className="truncate">{selected?.label ?? "Select..."}</span>
        <ChevronDown
          className={`size-3 text-muted-foreground shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>

      {open ? (
        <div
          className={`absolute right-0 top-full mt-1 z-50 ${menuWidthClassName} max-w-[280px] rounded-xl border border-border bg-popover text-popover-foreground shadow-lg p-1 max-h-64 overflow-y-auto`}
        >
          {options.map((opt) => {
            const active = opt.id === value;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  onChange(opt.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-[11px] text-left transition-colors cursor-pointer ${
                  active
                    ? "bg-accent text-accent-foreground font-medium"
                    : "hover:bg-muted/70 text-foreground"
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {active ? <Check className="size-3 text-primary shrink-0" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

interface StudioModelSelectorProps {
  value: StudioModelSelection | null;
  onChange: (next: StudioModelSelection) => void;
  compact?: boolean;
}

export function StudioModelSelector({
  value,
  onChange,
  compact = false,
}: StudioModelSelectorProps) {
  const { data: settings, isLoading } = useAiProviders();

  const activeProviders = useMemo(() => {
    return (
      settings?.providers.filter((p) => {
        if (!p.enabled) return false;
        if (p.type === "local") return true;
        return p.hasApiKey;
      }) ?? []
    );
  }, [settings?.providers]);

  const currentProvider = useMemo(() => {
    if (value?.provider) {
      const found = activeProviders.find((p) => p.id === value.provider);
      if (found) return found;
    }
    if (settings?.defaultProvider) {
      const def = activeProviders.find((p) => p.id === settings.defaultProvider);
      if (def) return def;
    }
    return activeProviders[0];
  }, [activeProviders, settings?.defaultProvider, value?.provider]);

  const { data: fetchedModels } = useQuery({
    queryKey: ["studio-ai-models", currentProvider?.id],
    queryFn: () => listAiModels(currentProvider!.id),
    enabled: !!currentProvider?.id,
    staleTime: 60_000,
  });

  const modelOptions = useMemo(() => {
    const map = new Map<string, string>();
    const isNonChatModel = (id: string) =>
      /(embedding|whisper|tts-|dall-e|moderation|babbage|davinci|sora|transcribe|realtime|audio)/i.test(
        id,
      );

    const addModel = (m: unknown) => {
      if (!m) return;
      if (typeof m === "string") {
        if (!isNonChatModel(m) && !map.has(m)) map.set(m, m);
      } else if (typeof m === "object" && "id" in m) {
        const obj = m as { id: string; name?: string };
        if (obj.id && !isNonChatModel(obj.id)) {
          map.set(obj.id, obj.name ? `${obj.name} (${obj.id})` : obj.id);
        }
      }
    };

    if (currentProvider?.selectedModel) addModel(currentProvider.selectedModel);
    if (currentProvider?.defaultModel) addModel(currentProvider.defaultModel);

    const providerModels = currentProvider?.models as unknown;
    if (Array.isArray(providerModels)) {
      for (const m of providerModels) addModel(m);
    } else if (providerModels && typeof providerModels === "object") {
      for (const key of Object.keys(providerModels as Record<string, unknown>)) addModel(key);
    }

    if (Array.isArray(fetchedModels)) {
      for (const m of fetchedModels) addModel(m);
    }

    return Array.from(map.entries()).map(([id, label]) => ({ id, label }));
  }, [currentProvider, fetchedModels]);

  useEffect(() => {
    if (!currentProvider) return;
    const validModel =
      value?.provider === currentProvider.id &&
      value.model &&
      modelOptions.some((o) => o.id === value.model)
        ? value.model
        : currentProvider.selectedModel ||
          currentProvider.defaultModel ||
          modelOptions[0]?.id ||
          "";

    if (
      !value ||
      value.provider !== currentProvider.id ||
      (validModel && value.model !== validModel)
    ) {
      if (validModel) {
        const next = { provider: currentProvider.id, model: validModel };
        writeStoredStudioModel(next);
        onChange(next);
      }
    }
  }, [currentProvider, modelOptions, onChange, value]);

  if (isLoading) {
    return <span className="text-[11px] text-muted-foreground">Loading models...</span>;
  }

  if (activeProviders.length === 0) {
    return (
      <Link
        to="/settings/ai-providers"
        className="inline-flex items-center gap-1 text-[11px] text-amber-600 dark:text-amber-400 hover:underline"
      >
        <Settings className="size-3" />
        Configure AI Provider
      </Link>
    );
  }

  const selectedProviderId = currentProvider?.id ?? "";
  const selectedModelId =
    value?.provider === selectedProviderId && value.model
      ? value.model
      : currentProvider?.selectedModel ||
        currentProvider?.defaultModel ||
        modelOptions[0]?.id ||
        "";

  const providerOptions = activeProviders.map((p) => ({ id: p.id, label: p.name }));

  return (
    <div className={`flex items-center gap-1.5 ${compact ? "w-full" : ""}`}>
      <ThemedDropdown
        ariaLabel="AI Provider"
        value={selectedProviderId}
        options={providerOptions}
        buttonClassName="w-[105px] shrink-0"
        menuWidthClassName="min-w-[150px]"
        onChange={(nextProviderId) => {
          const nextProv = activeProviders.find((p) => p.id === nextProviderId);
          if (!nextProv) return;
          const nextModel = nextProv.selectedModel || nextProv.defaultModel || "";
          const next = { provider: nextProv.id, model: nextModel };
          writeStoredStudioModel(next);
          onChange(next);
        }}
      />

      <ThemedDropdown
        ariaLabel="AI Model"
        value={selectedModelId}
        options={modelOptions}
        buttonClassName="flex-1 min-w-0 max-w-[200px]"
        menuWidthClassName="min-w-[220px]"
        onChange={(nextModelId) => {
          const next = { provider: selectedProviderId, model: nextModelId };
          writeStoredStudioModel(next);
          onChange(next);
        }}
      />
    </div>
  );
}
