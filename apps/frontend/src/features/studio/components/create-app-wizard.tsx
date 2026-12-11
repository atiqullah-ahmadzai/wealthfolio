import { useState } from "react";
import { Sparkles, X, ArrowRight, ArrowLeft, Check, Loader2 } from "lucide-react";
import { deleteAiThread } from "@/adapters";
import {
  DEFAULT_STUDIO_THEMES,
  STARTER_PROMPTS,
  STUDIO_CLARIFY_SYSTEM_PROMPT,
  type StudioThemeOption,
} from "../prompts";
import { streamStudioChat } from "../api";
import {
  StudioModelSelector,
  type StudioModelSelection,
} from "./studio-model-selector";

interface ClarifyingQuestion {
  id: string;
  question: string;
  options: string[];
}

export interface CreateAppWizardResult {
  name: string;
  description: string;
  prompt: string;
  layoutPreset: string;
  layoutPromptHint: string;
  theme: StudioThemeOption;
  clarifications: Array<{ question: string; answer: string }>;
}

interface CreateAppWizardProps {
  open: boolean;
  modelSelection: StudioModelSelection | null;
  onModelChange: (next: StudioModelSelection) => void;
  onClose: () => void;
  onCreate: (result: CreateAppWizardResult) => void;
}

export function CreateAppWizard({
  open,
  modelSelection,
  onModelChange,
  onClose,
  onCreate,
}: CreateAppWizardProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [prompt, setPrompt] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [questions, setQuestions] = useState<ClarifyingQuestion[]>([]);
  const [selectedChips, setSelectedChips] = useState<string[]>([]);
  const [customClarification, setCustomClarification] = useState("");
  const [loadingClarify, setLoadingClarify] = useState(false);

  if (!open) return null;

  const resetAndClose = () => {
    setStep(1);
    setPrompt("");
    setName("");
    setDescription("");
    setQuestions([]);
    setSelectedChips([]);
    setCustomClarification("");
    setLoadingClarify(false);
    onClose();
  };

  const toggleChip = (label: string) => {
    setSelectedChips((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
    );
  };

  const handleNextToWizardStep2 = async () => {
    if (!prompt.trim()) return;
    setStep(2);
    setLoadingClarify(true);
    setQuestions([]);

    let tempThreadId: string | undefined;
    try {
      let fullText = "";
      for await (const event of streamStudioChat({
        content: `User wants to build: "${prompt.trim()}". Suggest a short app name, description, and 2 quick clarifying questions.`,
        systemPrompt: STUDIO_CLARIFY_SYSTEM_PROMPT,
        config: modelSelection
          ? { provider: modelSelection.provider, model: modelSelection.model }
          : undefined,
      })) {
        if (event.threadId && !tempThreadId) {
          tempThreadId = event.threadId;
        }
        if (event.type === "textDelta" && event.delta) {
          fullText += event.delta;
        }
      }

      const jsonMatch = fullText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as {
          suggestedName?: string;
          suggestedDescription?: string;
          questions?: ClarifyingQuestion[];
        };
        if (parsed.suggestedName && !name) setName(parsed.suggestedName);
        if (parsed.suggestedDescription && !description) {
          setDescription(parsed.suggestedDescription);
        }
        if (Array.isArray(parsed.questions)) {
          setQuestions(parsed.questions.slice(0, 3));
        }
      }
    } catch {
      // Non-blocking: user can proceed directly
    } finally {
      if (tempThreadId) {
        void deleteAiThread(tempThreadId).catch(() => {});
      }
      setLoadingClarify(false);
    }
  };

  const handleFinish = () => {
    const finalName =
      name.trim() ||
      prompt
        .trim()
        .split(/\s+/)
        .slice(0, 4)
        .join(" ");
    const clarifications: Array<{ question: string; answer: string }> = [];
    if (selectedChips.length > 0) {
      clarifications.push({
        question: "Selected options",
        answer: selectedChips.join(", "),
      });
    }
    if (customClarification.trim()) {
      clarifications.push({
        question: "Additional preference",
        answer: customClarification.trim(),
      });
    }

    onCreate({
      name: finalName,
      description: description.trim() || prompt.trim().slice(0, 140),
      prompt: prompt.trim(),
      layoutPreset: "auto",
      layoutPromptHint:
        "Choose the cleanest 12-column widget grid layout (3 to 5 well-proportioned widgets) tailored to this request.",
      theme: DEFAULT_STUDIO_THEMES[0],
      clarifications,
    });
    resetAndClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-border bg-card text-card-foreground shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="size-8 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
              <Sparkles className="size-4" />
            </div>
            <div>
              <h2 className="text-base font-semibold">Create Portfolio App</h2>
              <p className="text-xs text-muted-foreground">
                Step {step} of 2 — {step === 1 ? "Describe your tool" : "Quick details"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <StudioModelSelector value={modelSelection} onChange={onModelChange} />
            <button
              type="button"
              onClick={resetAndClose}
              className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {step === 1 ? (
            <>
              <div className="space-y-2">
                <label className="text-sm font-medium">
                  What investment tool would you like to create?
                </label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  rows={4}
                  placeholder="e.g., Show what happens to my portfolio if tech stocks drop 20% and ETFs drop 10%, with interactive sliders..."
                  className="w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40 resize-none"
                />
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Or start from an example
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.title}
                      type="button"
                      onClick={() => {
                        setPrompt(starter.prompt);
                        setName(starter.title);
                      }}
                      className="text-left p-3 rounded-xl border border-border bg-background hover:border-primary/50 hover:bg-muted/40 transition-colors cursor-pointer space-y-1"
                    >
                      <div className="text-xs font-semibold text-foreground">{starter.title}</div>
                      <p className="text-[11px] text-muted-foreground line-clamp-2">
                        {starter.prompt}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : loadingClarify ? (
            <div className="py-16 flex flex-col items-center justify-center text-center gap-4">
              <div className="size-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center">
                <Loader2 className="size-6 animate-spin" />
              </div>
              <div className="space-y-1 max-w-sm">
                <h3 className="text-sm font-semibold text-foreground">
                  Analyzing your app idea...
                </h3>
                <p className="text-xs text-muted-foreground">
                  Preparing a suggested title and quick clarifying options.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLoadingClarify(false)}
                className="text-xs text-muted-foreground hover:text-foreground underline cursor-pointer"
              >
                Skip suggestions and continue
              </button>
            </div>
          ) : (
            <>
              {/* App Title & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">App Name</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Wealth Through Time"
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Short Description
                  </label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What does this app help you analyze?"
                    className="w-full rounded-lg border border-border bg-background px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary/40"
                  />
                </div>
              </div>

              {/* Unified Multi-Select Quick Clarifications */}
              <div className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Quick Clarifications (Optional — Select Multiple)
                </span>
                <div className="rounded-xl border border-border bg-background p-3 space-y-2.5">
                  {questions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from(
                        new Set(questions.flatMap((q) => q.options ?? [])),
                      ).map((opt) => {
                        const selected = selectedChips.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => toggleChip(opt)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                              selected
                                ? "bg-primary text-primary-foreground border-primary"
                                : "bg-muted/50 text-foreground border-border hover:border-primary/50"
                            }`}
                          >
                            {selected ? <Check className="size-3" /> : null}
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                  <input
                    type="text"
                    value={customClarification}
                    onChange={(e) => setCustomClarification(e.target.value)}
                    placeholder="Add any extra preference (optional)..."
                    className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs focus:outline-none focus:ring-1 focus:ring-primary/40"
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-border bg-muted/20">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium hover:bg-muted cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={resetAndClose}
              className="px-3 py-1.5 rounded-lg text-xs text-muted-foreground hover:text-foreground cursor-pointer"
            >
              Cancel
            </button>
          )}

          {step === 1 ? (
            <button
              type="button"
              disabled={!prompt.trim()}
              onClick={() => void handleNextToWizardStep2()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              Next
              <ArrowRight className="size-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={loadingClarify}
              onClick={handleFinish}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="size-3.5" />
              Generate Interactive App
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
