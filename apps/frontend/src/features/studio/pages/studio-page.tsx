import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMatch, useNavigate } from "react-router-dom";
import {
  Sparkles,
  Plus,
  ArrowUp,
  Pin,
  PinOff,
  Share2,
  Globe,
  Trash2,
  Move,
  RotateCcw,
  History,
  Wrench,
  Upload,
  Loader2,
  Brain,
  Check,
  Pencil,
  Copy,
  X,
  PanelRightClose,
  PanelRightOpen,
} from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { addAiThreadTag, deleteAiThread, getAiThreadMessages } from "@/adapters";
import { AI_THREADS_KEY } from "@/features/ai-assistant/hooks/use-threads";
import {
  createStudioApp,
  deleteStudioApp,
  importSharedStudioApp,
  listStudioApps,
  listStudioAppVersions,
  publishStudioAppVersion,
  streamStudioChat,
  updateStudioApp,
} from "../api";
import {
  DEFAULT_STUDIO_THEMES,
  STUDIO_SYSTEM_PROMPT,
  applyStudioResponseToCode,
  stripCodeAndPatchesFromMarkdown,
  type StudioThemeOption,
} from "../prompts";
import { StudioSandboxFrame } from "../runtime/studio-sandbox-frame";
import {
  parseLayoutAndTheme,
  serializeLayoutAndTheme,
} from "../runtime/studio-layout-codec";
import { CreateAppWizard, type CreateAppWizardResult } from "../components/create-app-wizard";
import { ShareAppModal } from "../components/share-app-modal";
import {
  StudioModelSelector,
  readStoredStudioModel,
  type StudioModelSelection,
} from "../components/studio-model-selector";
import { StudioMarkdown } from "../components/studio-markdown";
import { notifyStudioAppsChanged } from "../studio-events";
import type {
  SharedAppBundle,
  StudioAppRecord,
  StudioAppVersionRecord,
  StudioChatMessage,
  WidgetLayoutItem,
} from "../types";

export default function StudioPage() {
  const appMatch = useMatch("/studio/apps/:appId");
  const appId = appMatch?.params.appId;
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [apps, setApps] = useState<StudioAppRecord[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [activeApp, setActiveApp] = useState<StudioAppRecord | null>(null);
  const [versions, setVersions] = useState<StudioAppVersionRecord[]>([]);
  const [activeVersionNumber, setActiveVersionNumber] = useState<number | null>(null);

  // Inline rename state in App List
  const [renamingAppId, setRenamingAppId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");

  // Live workspace state
  const [liveCode, setLiveCode] = useState("");
  const [liveLayout, setLiveLayout] = useState<WidgetLayoutItem[]>([]);
  const [liveTheme, setLiveTheme] = useState<StudioThemeOption | null>(null);
  const [layoutSavedFlash, setLayoutSavedFlash] = useState(false);
  const [editLayout, setEditLayout] = useState(false);
  const [resetCounter, setResetCounter] = useState(0);
  const [showVersions, setShowVersions] = useState(false);
  const [showChat, setShowChat] = useState(true);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [isAutoFixing, setIsAutoFixing] = useState(false);
  const autoFixAttemptsRef = useRef<number>(0);

  // Modals
  const [wizardOpen, setWizardOpen] = useState(false);
  const [shareApp, setShareApp] = useState<StudioAppRecord | null>(null);
  const [deleteCandidate, setDeleteCandidate] = useState<StudioAppRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Chat & streaming state
  const [modelSelection, setModelSelection] = useState<StudioModelSelection | null>(() =>
    readStoredStudioModel(),
  );
  const [messages, setMessages] = useState<StudioChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [generationElapsedSec, setGenerationElapsedSec] = useState(0);
  const [streamingReasoning, setStreamingReasoning] = useState("");
  const [streamingText, setStreamingText] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const activeAppIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeAppIdRef.current = activeApp?.id ?? null;
  }, [activeApp]);

  const loadApps = useCallback(async () => {
    try {
      const list = await listStudioApps();
      setApps(list);
      return list;
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to load Studio apps");
      return [];
    } finally {
      setLoadingApps(false);
    }
  }, []);

  const selectApp = useCallback(async (app: StudioAppRecord) => {
    setActiveApp(app);
    setLiveCode(app.code);
    const parsedLayout = parseLayoutAndTheme(app.layoutJson);
    setLiveLayout(parsedLayout.items);
    setLiveTheme(parsedLayout.theme ?? null);
    setEditLayout(false);
    setRuntimeError(null);
    setShowVersions(false);
    let restoredMessages: StudioChatMessage[] = [];
    if (app.threadId) {
      try {
        const threadMsgs = await getAiThreadMessages(app.threadId);
        restoredMessages = threadMsgs
          .filter((m) => m.role === "user" || m.role === "assistant")
          .map((m) => {
            const parts = Array.isArray(m.content?.parts) ? m.content.parts : [];
            const rawText =
              parts
                .filter((p) => p.type === "text")
                .map((p) => {
                  const rec = p as unknown as { content?: string; text?: string };
                  return rec.content ?? rec.text ?? "";
                })
                .join("\n")
                .trim() ||
              String((m.content as unknown as { text?: string })?.text ?? "").trim();

            let displayContent = rawText;
            if (m.role === "user") {
              if (rawText.startsWith("The current StudioApp threw this compile/runtime error")) {
                return null;
              }
              const goalBlock = rawText.match(/Goal:\s*([\s\S]*?)(?:\nLayout guidance:|$)/);
              const reqBlock = rawText.match(
                /User request:\s*([\s\S]*?)(?:\n\nCurrent StudioApp code:|\nCurrent StudioApp code:|$)/,
              );
              if (reqBlock?.[1]) {
                displayContent = reqBlock[1].trim();
              } else if (goalBlock?.[1]) {
                displayContent = goalBlock[1].trim();
              } else {
                displayContent = stripCodeAndPatchesFromMarkdown(
                  rawText
                    .replace(/Current StudioApp code:[\s\S]*$/g, "")
                    .replace(/For targeted edits[\s\S]*$/g, ""),
                );
              }
            } else {
              displayContent =
                stripCodeAndPatchesFromMarkdown(rawText) ||
                "Updated your interactive portfolio app.";
            }

            if (!displayContent.trim()) return null;

            return {
              id: m.id,
              role: m.role as "user" | "assistant",
              content: displayContent,
              timestamp: m.createdAt ?? app.updatedAt,
            };
          })
          .filter((msg): msg is StudioChatMessage => msg !== null);
      } catch {
        // Fall back to welcome message below
      }
    }

    setMessages(
      restoredMessages.length > 0
        ? restoredMessages
        : [
            {
              id: `welcome-${app.id}`,
              role: "assistant",
              content: `Loaded **${app.name}**. Ask me to add controls, charts, breakdowns, or scenario comparisons—or toggle **Edit Layout** to drag and resize widgets.`,
              timestamp: app.updatedAt,
            },
          ],
    );
    try {
      const v = await listStudioAppVersions(app.id);
      setVersions(v);
      const matching = v.find((item) => item.code === app.code);
      setActiveVersionNumber(matching?.versionNumber ?? v[0]?.versionNumber ?? 1);
    } catch {
      setVersions([]);
      setActiveVersionNumber(null);
    }
  }, []);

  useEffect(() => {
    // Skip re-selecting when we just navigated to the already-active app (e.g. during creation)
    if (appId && activeAppIdRef.current === appId) {
      return;
    }
    void (async () => {
      const list = await loadApps();
      if (appId) {
        const match = list.find((a) => a.id === appId);
        if (match) {
          await selectApp(match);
          return;
        }
      }
      if (list.length > 0 && !activeAppIdRef.current) {
        await selectApp(list[0]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingText, streamingReasoning]);

  useEffect(() => {
    if (!isGenerating) {
      setGenerationElapsedSec(0);
      return;
    }
    const startedAt = Date.now();
    const interval = window.setInterval(() => {
      setGenerationElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);
    return () => window.clearInterval(interval);
  }, [isGenerating]);

  const runGeneration = useCallback(
    async ({
      userVisiblePrompt,
      llmPrompt,
      targetApp,
      createMeta,
      isAutoFix = false,
    }: {
      userVisiblePrompt: string;
      llmPrompt: string;
      targetApp: StudioAppRecord | null;
      createMeta?: { name: string; description: string; layoutPreset: string };
      isAutoFix?: boolean;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsGenerating(true);
      setStreamConnected(false);
      setIsAutoFixing(isAutoFix);
      if (!isAutoFix) {
        autoFixAttemptsRef.current = 0;
      }
      setStreamingReasoning("");
      setStreamingText("");
      setRuntimeError(null);
      setStatusMessage(null);

      if (!isAutoFix) {
        const userMsg: StudioChatMessage = {
          id: `u-${Date.now()}`,
          role: "user",
          content: userVisiblePrompt,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, userMsg]);
      }

      let accText = "";
      let accReasoning = "";
      let streamThreadId = targetApp?.threadId ?? undefined;
      let taggedThread = false;

      try {
        for await (const event of streamStudioChat(
          {
            threadId: streamThreadId,
            content: llmPrompt,
            systemPrompt: STUDIO_SYSTEM_PROMPT,
            config: modelSelection
              ? {
                  provider: modelSelection.provider,
                  model: modelSelection.model,
                  thinking: true,
                }
              : { thinking: true },
          },
          controller.signal,
        )) {
          if (!streamConnected) setStreamConnected(true);
          if (event.threadId && !streamThreadId) {
            streamThreadId = event.threadId;
          }
          if (streamThreadId && !taggedThread) {
            taggedThread = true;
            void addAiThreadTag(streamThreadId, "app-studio")
              .then(() => queryClient.invalidateQueries({ queryKey: AI_THREADS_KEY }))
              .catch(() => {});
          }
          if (event.type === "reasoningDelta" && event.delta) {
            accReasoning += event.delta;
            setStreamingReasoning(accReasoning);
          } else if (event.type === "textDelta" && event.delta) {
            accText += event.delta;
            setStreamingText(accText);
          } else if (event.type === "error") {
            throw new Error(event.message || `AI error (${event.code})`);
          }
        }

        const patchResult = applyStudioResponseToCode(liveCode, accText);
        const extractedCode = patchResult.code;
        const cleanSummary = stripCodeAndPatchesFromMarkdown(accText);
        const assistantMsg: StudioChatMessage = {
          id: `a-${Date.now()}`,
          role: "assistant",
          content:
            cleanSummary ||
            (extractedCode ? "Updated your interactive portfolio app." : accText),
          reasoning: accReasoning || undefined,
          code: extractedCode ?? undefined,
          timestamp: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (extractedCode) {
          setLiveCode(extractedCode);
          if (targetApp) {
            const updated = await updateStudioApp(targetApp.id, {
              code: extractedCode,
              layoutJson: serializeLayoutAndTheme(liveLayout, liveTheme),
              threadId: streamThreadId ?? targetApp.threadId,
              promptSummary: userVisiblePrompt.slice(0, 140),
              recordVersion: true,
            });
            setActiveApp(updated);
            setApps((prev) => [updated, ...prev.filter((a) => a.id !== updated.id)]);
            const nextVersions = await listStudioAppVersions(updated.id);
            setVersions(nextVersions);
            setActiveVersionNumber(nextVersions[0]?.versionNumber ?? 1);
            notifyStudioAppsChanged();
          } else if (createMeta) {
            const created = await createStudioApp({
              name: createMeta.name,
              description: createMeta.description,
              layoutPreset: createMeta.layoutPreset,
              code: extractedCode,
              layoutJson: "[]",
              threadId: streamThreadId ?? null,
              pinnedToSidebar: false,
              promptSummary: userVisiblePrompt.slice(0, 140),
            });
            setActiveApp(created);
            setLiveLayout([]);
            setApps((prev) => [created, ...prev]);
            const nextVersions = await listStudioAppVersions(created.id);
            setVersions(nextVersions);
            setActiveVersionNumber(nextVersions[0]?.versionNumber ?? 1);
            notifyStudioAppsChanged();
            navigate(`/studio/apps/${created.id}`, { replace: true });
          }
        } else {
          setStatusMessage(
            "The model replied without a runnable code block. Try asking it to output the complete StudioApp code.",
          );
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          const rawMsg = err instanceof Error ? err.message : String(err);
          const modelLabel = modelSelection
            ? ` [${modelSelection.provider}/${modelSelection.model}]`
            : "";
          const msg = `${rawMsg}${modelLabel}`;
          setStatusMessage(msg);
          setMessages((prev) => [
            ...prev,
            {
              id: `err-${Date.now()}`,
              role: "assistant",
              content: `**Error:** ${msg}`,
              timestamp: new Date().toISOString(),
            },
          ]);
        }
      } finally {
        setIsGenerating(false);
        setStreamConnected(false);
        setIsAutoFixing(false);
        setStreamingReasoning("");
        setStreamingText("");
      }
    },
    [liveLayout, liveTheme, modelSelection, navigate],
  );

  const handleWizardCreate = async (result: CreateAppWizardResult) => {
    const clarificationLines =
      result.clarifications.length > 0
        ? `\n\nUser clarifications:\n${result.clarifications
            .map((c) => `- ${c.question} -> ${c.answer}`)
            .join("\n")}`
        : "";

    const themeInstruction =
      result.theme && result.theme.id !== "inherit" && result.theme.colors.length > 0
        ? `\nColor palette preference ("${result.theme.name}"): use these chart/accent colors [${result.theme.colors.map((c) => `"${c}"`).join(", ")}] for charts, progress bars, and highlights while keeping Wealthfolio's semantic card/background/text tokens.`
        : `\nTheme: use Wealthfolio's current active theme tokens (StudioUI.CHART_COLORS & semantic Tailwind tokens).`;

    const llmPrompt = `Build a new interactive Wealthfolio app named "${result.name}".
Goal: ${result.prompt}
Layout guidance: ${result.layoutPromptHint}${themeInstruction}${clarificationLines}

Remember: keep text minimal and visual-first (charts, KPIs, sliders, progress bars, StudioUI.Select dropdowns, StudioUI.DataTable). Output a brief Markdown summary and ONE complete \`\`\`tsx\`\`\` block defining \`StudioApp\` with \`useAppState(wealthfolio)\` and \`widgets[]\`, and \`export default StudioApp;\`.`;

    const placeholderCode = `const StudioApp = {
  widgets: [
    {
      id: "draft-placeholder",
      title: ${JSON.stringify(result.name)},
      defaultLayout: { x: 0, y: 0, w: 12, h: 6, minW: 4, minH: 3 },
      render: () => (
        <StudioUI.EmptyState
          title="Draft App Ready"
          description="Use the Builder Chat on the right to generate or resume building this app."
        />
      ),
    },
  ],
};
export default StudioApp;`;

    setShowChat(true);
    setRuntimeError(null);
    setStatusMessage(null);

    const chosenTheme =
      result.theme && result.theme.id !== "inherit" && result.theme.colors.length > 0
        ? result.theme
        : null;
    const initialLayoutJson = serializeLayoutAndTheme([], chosenTheme);

    try {
      const created = await createStudioApp({
        name: result.name,
        description: result.description,
        layoutPreset: result.layoutPreset,
        code: placeholderCode,
        layoutJson: initialLayoutJson,
        threadId: null,
        pinnedToSidebar: false,
        promptSummary: `Draft: ${result.prompt.slice(0, 120)}`,
      });
      activeAppIdRef.current = created.id;
      setActiveApp(created);
      setLiveCode(created.code);
      setLiveLayout([]);
      setLiveTheme(chosenTheme);
      setApps((prev) => [created, ...prev]);
      const initialVersions = await listStudioAppVersions(created.id);
      setVersions(initialVersions);
      setActiveVersionNumber(initialVersions[0]?.versionNumber ?? 1);
      setMessages([]);
      notifyStudioAppsChanged();
      navigate(`/studio/apps/${created.id}`, { replace: true });

      void runGeneration({
        userVisiblePrompt: result.prompt,
        llmPrompt,
        targetApp: created,
      });
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to create draft app");
    }
  };

  const handleSendRefinement = () => {
    const trimmed = chatInput.trim();
    if (!trimmed || isGenerating) return;
    setChatInput("");

    if (!activeApp && !liveCode) {
      void handleWizardCreate({
        name: trimmed.split(/\s+/).slice(0, 4).join(" "),
        description: trimmed.slice(0, 140),
        prompt: trimmed,
        layoutPreset: "auto",
        layoutPromptHint:
          "Choose the best 12-column widget grid layout (3 to 5 widgets) tailored to this request.",
        theme: DEFAULT_STUDIO_THEMES[0],
        clarifications: [],
      });
      return;
    }

    const llmPrompt = `Update the existing Wealthfolio StudioApp below based on the user's request.

User request: ${trimmed}

Current StudioApp code:
\`\`\`tsx
${liveCode}
\`\`\`

For targeted edits, prefer one or more exact search-and-replace blocks instead of rewriting the whole file:
<<<SEARCH
exact lines from current code
===
replacement lines
>>>REPLACE

Only output a full \`\`\`tsx\`\`\` block if the change restructures most of the app. Start with a brief summary of what changed.`;

    void runGeneration({
      userVisiblePrompt: trimmed,
      llmPrompt,
      targetApp: activeApp,
    });
  };

  const handleAutoFix = useCallback(
    (errorMessage?: string) => {
      const targetErr = errorMessage ?? runtimeError;
      if (!targetErr || isGenerating || !liveCode) return;
      const llmPrompt = `The current StudioApp threw this compile/runtime error inside the sandbox:
${targetErr}

Current StudioApp code:
\`\`\`tsx
${liveCode}
\`\`\`

Fix the bug completely and return the full working \`\`\`tsx\`\`\` code block without any import statements.`;

      void runGeneration({
        userVisiblePrompt: "Automatically fixed a rendering issue.",
        llmPrompt,
        targetApp: activeApp,
        isAutoFix: true,
      });
    },
    [activeApp, isGenerating, liveCode, runGeneration, runtimeError],
  );

  // Automatically repair compile/runtime errors without showing an error screen (up to 2 attempts)
  useEffect(() => {
    if (!runtimeError || isGenerating || !liveCode) return;
    if (autoFixAttemptsRef.current >= 2) return;
    autoFixAttemptsRef.current += 1;
    handleAutoFix(runtimeError);
  }, [handleAutoFix, isGenerating, liveCode, runtimeError]);

  // Auto-save widget layout whenever user finishes dragging or resizing a widget
  const handleLayoutChange = useCallback(
    async (next: WidgetLayoutItem[]) => {
      setLiveLayout(next);
      if (!activeApp) return;
      try {
        const updated = await updateStudioApp(activeApp.id, {
          layoutJson: serializeLayoutAndTheme(next, liveTheme),
          recordVersion: false,
        });
        setActiveApp(updated);
        setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
        setLayoutSavedFlash(true);
        window.setTimeout(() => setLayoutSavedFlash(false), 1800);
      } catch (err) {
        setStatusMessage(err instanceof Error ? err.message : "Failed to save widget layout");
      }
    },
    [activeApp, liveTheme],
  );

  const handleResetLayout = async () => {
    setLiveLayout([]);
    setResetCounter((c) => c + 1);
    if (activeApp) {
      const updated = await updateStudioApp(activeApp.id, {
        layoutJson: serializeLayoutAndTheme([], liveTheme),
        recordVersion: false,
      });
      setActiveApp(updated);
      setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    }
  };

  const handleTogglePin = async (app: StudioAppRecord) => {
    const nextPinned = app.pinnedToSidebar === 0;
    const updated = await updateStudioApp(app.id, {
      pinnedToSidebar: nextPinned,
      recordVersion: false,
    });
    setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
    if (activeApp?.id === updated.id) setActiveApp(updated);
    notifyStudioAppsChanged();
  };

  const handleStartRename = (app: StudioAppRecord) => {
    setRenamingAppId(app.id);
    setRenameDraft(app.name);
  };

  const handleCommitRename = async (app: StudioAppRecord) => {
    const trimmed = renameDraft.trim();
    setRenamingAppId(null);
    if (!trimmed || trimmed === app.name) return;
    try {
      const updated = await updateStudioApp(app.id, {
        name: trimmed,
        recordVersion: false,
      });
      setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      if (activeApp?.id === updated.id) setActiveApp(updated);
      notifyStudioAppsChanged();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to rename app");
    }
  };

  const handleDuplicateApp = async (app: StudioAppRecord) => {
    try {
      const copied = await createStudioApp({
        name: `${app.name} (Copy)`,
        description: app.description,
        layoutPreset: app.layoutPreset,
        code: app.code,
        layoutJson: app.layoutJson,
        pinnedToSidebar: false,
        promptSummary: `Duplicated from ${app.name}`,
      });
      setApps((prev) => [copied, ...prev]);
      notifyStudioAppsChanged();
      await selectApp(copied);
      navigate(`/studio/apps/${copied.id}`, { replace: true });
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to copy app");
    }
  };

  const handleConfirmDeleteApp = async () => {
    if (!deleteCandidate) return;
    const app = deleteCandidate;
    setIsDeleting(true);
    try {
      await deleteStudioApp(app.id);
      if (app.threadId) {
        void deleteAiThread(app.threadId)
          .then(() => queryClient.invalidateQueries({ queryKey: AI_THREADS_KEY }))
          .catch(() => {});
      }
      const remaining = apps.filter((a) => a.id !== app.id);
      setApps(remaining);
      notifyStudioAppsChanged();
      setDeleteCandidate(null);
      if (activeApp?.id === app.id) {
        if (remaining.length > 0) {
          await selectApp(remaining[0]);
          navigate(`/studio/apps/${remaining[0].id}`, { replace: true });
        } else {
          setActiveApp(null);
          setLiveCode("");
          setLiveLayout([]);
          setVersions([]);
          setActiveVersionNumber(null);
          setMessages([]);
          navigate("/studio", { replace: true });
        }
      }
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to delete app");
    } finally {
      setIsDeleting(false);
    }
  };

  const handlePublishVersion = async (v: StudioAppVersionRecord) => {
    if (!activeApp) return;
    const fileName = v.fileName ?? `v${v.versionNumber}.tsx`;
    try {
      const updated = await publishStudioAppVersion(activeApp.id, fileName);
      setActiveApp(updated);
      setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      notifyStudioAppsChanged();
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Failed to publish version");
    }
  };

  const handleRestoreVersion = async (v: StudioAppVersionRecord) => {
    setShowVersions(false);
    if (!activeApp) return;
    // Clicking the currently active version does nothing (never creates a duplicate version)
    if (v.versionNumber === activeVersionNumber) return;

    const restored = parseLayoutAndTheme(v.layoutJson);
    setLiveCode(v.code);
    setLiveLayout(restored.items);
    setLiveTheme(restored.theme ?? null);
    setActiveVersionNumber(v.versionNumber);
    setResetCounter((c) => c + 1);

    const updated = await updateStudioApp(activeApp.id, {
      code: v.code,
      layoutJson: v.layoutJson,
      recordVersion: false,
    });
    setActiveApp(updated);
    setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const bundle = JSON.parse(text) as SharedAppBundle;
      const imported = await importSharedStudioApp({
        name: bundle.name,
        description: bundle.description ?? null,
        layoutPreset: bundle.layoutPreset ?? null,
        code: bundle.code,
        layoutJson: bundle.layoutJson ?? "[]",
      });
      setApps((prev) => [imported, ...prev]);
      notifyStudioAppsChanged();
      await selectApp(imported);
      navigate(`/studio/apps/${imported.id}`, { replace: true });
    } catch (err) {
      setStatusMessage(err instanceof Error ? err.message : "Invalid .wfapp.json file");
    } finally {
      e.target.value = "";
    }
  };

  const isPinned = useMemo(() => activeApp?.pinnedToSidebar === 1, [activeApp]);

  return (
    <div className="flex h-[calc(100vh-1rem)] w-full overflow-hidden bg-background">
      {/* Left Sidebar: Saved App List */}
      <aside className="w-64 shrink-0 border-r border-border bg-card/40 flex flex-col">
        <div className="h-12 px-3.5 border-b border-border flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="size-4 text-primary shrink-0" />
            <h1 className="text-sm font-semibold tracking-tight truncate">App Studio</h1>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              title="Import shared .wfapp.json"
              onClick={() => fileInputRef.current?.click()}
              className="size-7 rounded-lg border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground flex items-center justify-center cursor-pointer transition-colors"
            >
              <Upload className="size-3.5" />
            </button>
            <button
              type="button"
              title="Create new app"
              aria-label="Create new app"
              onClick={() => setWizardOpen(true)}
              className="size-7 rounded-lg bg-foreground text-background hover:opacity-90 flex items-center justify-center cursor-pointer transition-opacity shadow-xs"
            >
              <Plus className="size-4" />
            </button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.wfapp.json"
            className="hidden"
            onChange={(e) => void handleImportFile(e)}
          />
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingApps ? (
            <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
              <Loader2 className="size-3.5 animate-spin" />
              Loading apps...
            </div>
          ) : apps.length === 0 ? (
            <div className="p-4 text-center space-y-2">
              <p className="text-xs font-medium text-foreground">No custom apps yet</p>
              <p className="text-[11px] text-muted-foreground">
                Click <strong>Create New App</strong> to build your first interactive portfolio
                tool with AI.
              </p>
            </div>
          ) : (
            apps.map((app) => {
              const selected = activeApp?.id === app.id;
              const isRenaming = renamingAppId === app.id;
              return (
                <div
                  key={app.id}
                  onClick={() => {
                    if (isRenaming) return;
                    void selectApp(app);
                    navigate(`/studio/apps/${app.id}`, { replace: true });
                  }}
                  className={`group rounded-lg px-2.5 py-2 cursor-pointer transition-colors border ${
                    selected
                      ? "bg-primary/10 border-primary/30 text-foreground"
                      : "border-transparent hover:bg-muted/60 text-foreground"
                  }`}
                >
                  {isRenaming ? (
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") void handleCommitRename(app);
                          if (e.key === "Escape") setRenamingAppId(null);
                        }}
                        className="flex-1 min-w-0 rounded border border-primary/50 bg-background px-1.5 py-0.5 text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        title="Save name"
                        onClick={() => void handleCommitRename(app)}
                        className="p-1 rounded hover:bg-background text-emerald-600 cursor-pointer"
                      >
                        <Check className="size-3" />
                      </button>
                      <button
                        type="button"
                        title="Cancel"
                        onClick={() => setRenamingAppId(null)}
                        className="p-1 rounded hover:bg-background text-muted-foreground cursor-pointer"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold truncate flex-1 min-w-0" title={app.name}>
                          {app.name}
                        </span>
                        <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            type="button"
                            title="Rename app"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleStartRename(app);
                            }}
                            className="p-1 rounded hover:bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <Pencil className="size-3" />
                          </button>
                          <button
                            type="button"
                            title="Duplicate app"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDuplicateApp(app);
                            }}
                            className="p-1 rounded hover:bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <Copy className="size-3" />
                          </button>
                          <button
                            type="button"
                            title="Delete app"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteCandidate(app);
                            }}
                            className="p-1 rounded hover:bg-destructive/15 text-muted-foreground hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                      </div>
                      {app.description ? (
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {app.description}
                        </p>
                      ) : null}
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Center: Live Sandboxed Preview */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Toolbar */}
        <header className="h-12 shrink-0 border-b border-border px-4 flex items-center justify-between gap-2 bg-card/30">
          <div className="min-w-0 flex items-center gap-2">
            <h2 className="text-sm font-semibold truncate">
              {activeApp?.name ?? (isGenerating ? "Generating new app..." : "AI Portfolio App Studio")}
            </h2>
            {isGenerating ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 text-primary px-2 py-0.5 text-[11px] font-medium">
                <Loader2 className="size-3 animate-spin" />
                {isAutoFixing ? "Fixing errors..." : "Building..."}
              </span>
            ) : layoutSavedFlash ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 text-[11px] font-medium">
                <Check className="size-3" />
                Layout saved
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {liveCode ? (
              <>
                <button
                  type="button"
                  onClick={() => setEditLayout((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                    editLayout
                      ? "bg-primary text-primary-foreground border-primary"
                      : "border-border bg-background hover:bg-muted text-foreground"
                  }`}
                >
                  <Move className="size-3.5" />
                  {editLayout ? "Done Editing" : "Edit Layout"}
                </button>

                {editLayout ? (
                  <button
                    type="button"
                    title="Reset widget layout"
                    onClick={() => void handleResetLayout()}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-background hover:bg-muted text-xs cursor-pointer"
                  >
                    <RotateCcw className="size-3.5" />
                    Reset
                  </button>
                ) : null}

                {activeApp && versions.length > 0 ? (
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowVersions((v) => !v)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-background hover:bg-muted text-xs cursor-pointer"
                    >
                      <History className="size-3.5" />
                      v{activeVersionNumber ?? versions[0]?.versionNumber ?? 1}
                    </button>
                    {showVersions ? (
                      <div className="absolute right-0 mt-1 w-72 rounded-xl border border-border bg-popover text-popover-foreground shadow-lg z-30 p-1.5 space-y-1 max-h-72 overflow-y-auto">
                        {versions.map((v) => {
                          const fileName = v.fileName ?? `v${v.versionNumber}.tsx`;
                          const isCurrent = v.versionNumber === activeVersionNumber;
                          const isPublished = activeApp.publishedVersion === fileName;
                          return (
                            <div
                              key={v.id}
                              onClick={() => void handleRestoreVersion(v)}
                              className={`w-full text-left px-2.5 py-2 rounded-lg text-xs cursor-pointer flex items-center justify-between gap-2 ${
                                isCurrent ? "bg-accent text-accent-foreground" : "hover:bg-muted/70"
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-semibold font-mono">
                                    v{v.versionNumber}
                                  </span>
                                  {isCurrent ? (
                                    <Check className="size-3 text-primary shrink-0" />
                                  ) : null}
                                </div>
                                <div className="text-[11px] text-muted-foreground truncate">
                                  {v.promptSummary ?? "Snapshot"}
                                </div>
                              </div>
                              {isPublished ? (
                                <span className="shrink-0 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold">
                                  Published
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handlePublishVersion(v);
                                  }}
                                  className="shrink-0 rounded-md border border-border bg-background hover:bg-primary hover:text-primary-foreground hover:border-primary px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer"
                                >
                                  Publish
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {activeApp ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleTogglePin(activeApp)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-border bg-background hover:bg-muted text-xs cursor-pointer"
                    >
                      {isPinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
                      {isPinned ? "Unpin" : "Pin"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShareApp(activeApp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-border bg-background hover:bg-muted text-xs font-medium cursor-pointer"
                    >
                      <Share2 className="size-3.5" />
                      Share
                    </button>
                    <button
                      type="button"
                      title="Open app in new tab"
                      aria-label="Open app in new tab"
                      onClick={() =>
                        window.open(
                          `/studio/view/${activeApp.id}`,
                          "_blank",
                          "noopener,noreferrer",
                        )
                      }
                      className="p-1.5 rounded-md border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <Globe className="size-3.5" />
                    </button>
                  </>
                ) : null}
              </>
            ) : null}

            <button
              type="button"
              title={showChat ? "Hide AI Chat" : "Show AI Chat"}
              onClick={() => setShowChat((v) => !v)}
              className="p-1.5 rounded-md border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {showChat ? (
                <PanelRightClose className="size-3.5" />
              ) : (
                <PanelRightOpen className="size-3.5" />
              )}
            </button>
          </div>
        </header>

        {/* Gentle auto-fix status bar (no raw error screen on app) */}
        {runtimeError && !isGenerating ? (
          <div className="px-4 py-2 bg-muted/60 border-b border-border flex items-center justify-between gap-3">
            <span className="text-xs text-muted-foreground flex items-center gap-2">
              <Wrench className="size-3.5 text-primary" />
              Preview needs one more adjustment to finish rendering.
            </span>
            <button
              type="button"
              onClick={() => {
                autoFixAttemptsRef.current = 0;
                handleAutoFix(runtimeError);
              }}
              className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 cursor-pointer"
            >
              <Wrench className="size-3.5" />
              Retry Auto-Fix
            </button>
          </div>
        ) : null}

        {statusMessage ? (
          <div className="px-4 py-2 bg-amber-500/10 border-b border-amber-500/30 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between">
            <span>{statusMessage}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-xs underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        ) : null}

        {/* Preview Canvas */}
        <div className="flex-1 relative overflow-hidden">
          {!liveCode && !isGenerating ? (
            <div className="h-full flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="size-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
                <Sparkles className="size-6" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h3 className="text-lg font-semibold">Build Custom Portfolio Apps with AI</h3>
                <p className="text-xs text-muted-foreground">
                  Describe any stress test, concentration monitor, rebalancing simulator, or custom
                  dashboard. Every app runs safely on your live Wealthfolio data with draggable,
                  resizable widgets.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90 cursor-pointer"
              >
                <Plus className="size-4" />
                Create Your First App
              </button>
            </div>
          ) : (
            <StudioSandboxFrame
              appId={activeApp?.id}
              code={liveCode}
              layout={liveLayout}
              themeOverride={liveTheme}
              editLayout={editLayout}
              resetCounter={resetCounter}
              onLayoutChange={(next) => {
                void handleLayoutChange(next);
              }}
              onRuntimeError={setRuntimeError}
            />
          )}
        </div>
      </main>

      {/* Right Panel: Conversational Builder Chat */}
      {showChat ? (
        <aside className="w-80 xl:w-96 shrink-0 border-l border-border bg-card/40 flex flex-col">
          <div className="h-12 px-3 border-b border-border flex items-center">
            <StudioModelSelector
              value={modelSelection}
              onChange={setModelSelection}
              compact
            />
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`rounded-xl p-2.5 text-xs space-y-1.5 ${
                  msg.role === "user"
                    ? "bg-primary text-primary-foreground ml-6"
                    : "bg-muted/60 text-foreground mr-2 border border-border/60"
                }`}
              >
                {msg.role === "assistant" ? (
                  <StudioMarkdown content={msg.content} />
                ) : (
                  <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                )}
              </div>
            ))}

            {isGenerating ? (() => {
              const codeStartIdx = (() => {
                const fenceIdx = streamingText.indexOf("```");
                const patchIdx = streamingText.indexOf("<<<SEARCH");
                if (fenceIdx >= 0 && patchIdx >= 0) return Math.min(fenceIdx, patchIdx);
                return Math.max(fenceIdx, patchIdx);
              })();
              const liveProse =
                codeStartIdx >= 0 ? streamingText.slice(0, codeStartIdx).trim() : streamingText.trim();
              const liveCodeChars =
                codeStartIdx >= 0 ? streamingText.length - codeStartIdx : 0;
              const stage =
                liveCodeChars > 0
                  ? "writing-code"
                  : liveProse.length > 0
                    ? "drafting-plan"
                    : streamingReasoning.length > 0 || streamConnected
                      ? "thinking"
                      : "connecting";

              return (
                <div className="rounded-xl p-3 text-xs bg-muted/60 border border-border/60 space-y-2.5">
                  {/* Header with live elapsed timer + Stop button */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-primary font-medium">
                      <Loader2 className="size-3.5 animate-spin shrink-0" />
                      <span>
                        {isAutoFixing
                          ? "Fixing errors..."
                          : stage === "connecting"
                            ? "Connecting to model..."
                            : stage === "thinking"
                              ? "Thinking through architecture..."
                              : stage === "drafting-plan"
                                ? "Planning widgets & data..."
                                : "Writing interactive widgets..."}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] font-mono tabular-nums text-muted-foreground">
                        {generationElapsedSec}s
                      </span>
                      <button
                        type="button"
                        onClick={() => abortRef.current?.abort()}
                        className="text-[10px] px-1.5 py-0.5 rounded border border-border bg-background hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        Stop
                      </button>
                    </div>
                  </div>

                  {/* Step progress pills */}
                  <div className="flex flex-wrap gap-1 text-[10px]">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                      ✓ Connected
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded ${
                        stage === "thinking"
                          ? "bg-primary/15 text-primary font-medium"
                          : stage === "drafting-plan" || stage === "writing-code"
                            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            : "bg-background/60 text-muted-foreground"
                      }`}
                    >
                      {stage === "drafting-plan" || stage === "writing-code" ? "✓" : "●"} Reasoning
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded ${
                        stage === "writing-code"
                          ? "bg-primary/15 text-primary font-medium"
                          : "bg-background/60 text-muted-foreground"
                      }`}
                    >
                      {liveCodeChars > 0
                        ? `● Generating code (${liveCodeChars.toLocaleString()} chars)`
                        : "○ Generating code"}
                    </span>
                  </div>

                  {/* Live thinking stream */}
                  {streamingReasoning ? (
                    <details open className="rounded-lg bg-background/70 p-2 border border-border/60">
                      <summary className="cursor-pointer text-[11px] font-medium text-muted-foreground flex items-center gap-1">
                        <Brain className="size-3 text-primary" />
                        Thought process
                      </summary>
                      <p className="mt-1.5 text-[11px] text-muted-foreground max-h-40 overflow-y-auto whitespace-pre-wrap leading-relaxed">
                        {streamingReasoning}
                      </p>
                    </details>
                  ) : null}

                  {/* Live prose summary as it streams */}
                  {liveProse ? (
                    <div className="pt-1 border-t border-border/50">
                      <StudioMarkdown content={liveProse} />
                    </div>
                  ) : null}
                </div>
              );
            })() : null}
            <div ref={chatEndRef} />
          </div>

          <div className="p-3 border-t border-border">
            <div className="flex items-end gap-2 rounded-2xl border border-(color:--card-border) bg-card px-3 py-2 shadow-xs focus-within:ring-2 focus-within:ring-ring/30">
              <textarea
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendRefinement();
                  }
                }}
                rows={2}
                placeholder={
                  activeApp
                    ? "Refine this app (e.g., Add an equity decline slider...)"
                    : "Describe an app to generate..."
                }
                className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none resize-none leading-relaxed"
              />
              <button
                type="button"
                aria-label="Send message"
                disabled={isGenerating || !chatInput.trim()}
                onClick={handleSendRefinement}
                className="size-8 shrink-0 rounded-full bg-primary text-primary-foreground hover:opacity-90 disabled:opacity-40 cursor-pointer flex items-center justify-center transition-opacity"
              >
                <ArrowUp className="size-4" />
              </button>
            </div>
          </div>
        </aside>
      ) : null}

      <CreateAppWizard
        open={wizardOpen}
        modelSelection={modelSelection}
        onModelChange={setModelSelection}
        onClose={() => setWizardOpen(false)}
        onCreate={(r) => {
          void handleWizardCreate(r);
        }}
      />

      <ShareAppModal app={shareApp} onClose={() => setShareApp(null)} />

      {/* Delete App Confirmation Dialog */}
      {deleteCandidate ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card text-card-foreground shadow-2xl p-5 space-y-4">
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-foreground">Delete app?</h3>
              <p className="text-xs text-muted-foreground leading-relaxed">
                This will permanently delete <strong>{deleteCandidate.name}</strong>, all its
                saved versions, and its builder chat history. This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteCandidate(null)}
                className="px-3.5 py-1.5 rounded-lg border border-border bg-background hover:bg-muted text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleConfirmDeleteApp()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-destructive text-destructive-foreground hover:opacity-90 disabled:opacity-50 text-xs font-medium cursor-pointer"
              >
                {isDeleting ? <Loader2 className="size-3.5 animate-spin" /> : null}
                Delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
