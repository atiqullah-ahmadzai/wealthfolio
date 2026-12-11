# AI Portfolio App Studio — Prototype Write-Up

**AI Portfolio App Studio** extends **Wealthfolio** with a conversational, no-code application builder that lets portfolio managers and investment analysts generate, customize, iterate on, publish, and share interactive financial applications bound to live portfolio data.

---

## Quick Start (Local Demo Setup)

### Prerequisites
- Node.js (see `.node-version`), `pnpm` (`corepack enable pnpm`), and Rust (`rust-toolchain.toml`).
- Synthetic portfolio data imported via Settings → Accounts (e.g., `apps/frontend/public/sample-import.csv` and `sample-holdings-import.csv`).
- An AI provider configured under **Settings → AI Providers** (e.g., **OpenRouter** with `OPENROUTER_API_KEY`, or OpenAI).

### Environment
Copy `.env.web.example` to `.env.web` and set a 32-byte base64 `WF_SECRET_KEY`.

### Run Locally (Windows PowerShell)
Run backend and frontend in two terminals from the repository root:

```powershell
# Terminal 1 — Rust Axum Backend (127.0.0.1:8088)
node scripts/dev-web.mjs --server-only
```

```powershell
# Terminal 2 — React + Vite Frontend (http://localhost:1420)
$env:BUILD_TARGET = "web"
$env:WF_ENABLE_VITE_PROXY = "true"
pnpm --filter frontend exec vite
```

Open `http://localhost:1420` and click **App Studio** (above **Settings** in the sidebar).

---

## 1. Architecture & Implementation Approach

```text
+-------------------------------------------------------------------------+
| Wealthfolio Frontend (React + TypeScript + Vite)                        |
|  - Sidebar: App Studio + Pinned Standalone Apps (/studio/view/:appId)   |
|  - Studio Workspace (/studio): App List | Live Preview | Builder Chat   |
|  - Create Wizard (+): Prompt -> AI Clarifications -> Draft Creation     |
|  - Sandboxed Iframe (<iframe sandbox="allow-scripts"                    |
|        src="/studio-sandbox.html">)                                     |
|      * In-browser Sucrase TSX/JSX transpiler (zero CDN / zero HMR)      |
|      * Pre-injected React, Recharts, Lucide, StudioUI, @wealthfolio/ui  |
|      * react-grid-layout (drag & full-border resize, persisted layout)  |
|      * Live Wealthfolio CSS theme-token sync (Light/Dark + card tokens) |
|      * window.wealthfolio read-only SDK over postMessage RPC            |
+------------------------------------+------------------------------------+
                                     | /api/v1/* (Vite proxy)
                                     v
+-------------------------------------------------------------------------+
| Wealthfolio Axum Backend (Rust) + SQLite (WAL)                          |
|  - Reused: Portfolio engine, /api/v1/* APIs, crates/ai (rig-core)       |
|  - Minimal extensions:                                                  |
|      * Optional system_prompt override on SendMessageRequest            |
|      * Automatic "app-studio" thread tagging & /assistant isolation     |
|      * Repetition-guard exemption for fenced code & SEARCH/REPLACE      |
|      * Thin Axum Studio CRUD/Publish/Share routes (/api/v1/studio/*)    |
|  - Storage:                                                             |
|      * Single additive SQLite migration: studio_apps,                   |
|        studio_app_versions, studio_app_shares                           |
|      * Versioned TSX files on disk:                                     |
|        <profile_dir>/studio-apps/<appId>/v1.tsx, v2.tsx, ...            |
+-------------------------------------------------------------------------+
```

### Key Workflows
1. **Guided Creation:** Clicking **`+`** opens a 2-step wizard where the user describes an app (or selects a starter prompt), optionally toggles AI-suggested multi-select clarifying chips, and clicks **Generate**. A draft app is saved immediately so work is never lost if interrupted.
2. **Streaming & Targeted Iterative Edits:** Builder Chat streams live reasoning (`reasoningDelta`) and stage progress (`Connected → Reasoning → Generating code`). New apps generate a concise `StudioApp` TSX module; follow-up refinements emit targeted `<<<SEARCH ... === ... >>>REPLACE` patches applied client-side before saving the next version.
3. **Widget-Grid Contract & Theme Fidelity:** Generated apps export `{ useAppState(wealthfolio), widgets: [{ id, title, defaultLayout, render }] }`. Each widget renders inside Wealthfolio's native `@wealthfolio/ui` `Card` within `react-grid-layout`, enabling drag and full-border resize with auto-saved `layout_json`.
4. **Generic Read-Only Data Integration:** Generated apps call `window.wealthfolio` (`portfolio.getHoldings`, `portfolio.getValuations`, `accounts.getAll`, `activities.search`, `portfolio.getIncomeSummary`, `allocations.getTargets`) via `postMessage` RPC. The host normalizes Wealthfolio's domain types (e.g., `MonetaryValue { base, local }`) into flat numeric fields documented in `STUDIO_SYSTEM_PROMPT`, supporting arbitrary use cases without per-app backend integrations.
5. **Versioning, Publishing & Privacy-Safe Sharing:** Each edit writes `vN.tsx` on disk and retains the **latest 10 versions + the published version**. Users can publish any version (`v1`, `v2`, ...) from the Versions dropdown; pinned standalone views (`/studio/view/:appId`), new-tab views, and share links (`/studio/shared/:token` or `.wfapp.json`) always serve the published version. Shared apps contain **only code and layout—never financial data**—and bind live to the recipient's own portfolio.

---

## 2. Existing Platform Capabilities Reused

- **Portfolio Engine & Frontend Adapters (`crates/core`, `apps/frontend/src/adapters/`):** Reused `getHoldings`, `getHistoricalValuations`, `getAccounts`, `getActivities`, `getIncomeSummary`, and `listAllocationTargets` so generated apps inherit Wealthfolio's computed cost basis, FX conversion, and valuation history.
- **AI Orchestration & Streaming (`crates/ai`, `apps/server/src/api/ai_chat.rs`):** Reused Wealthfolio's `rig-core` streaming pipeline, configured AI providers (OpenRouter, OpenAI, etc.), `reasoningDelta`/`textDelta` NDJSON events, and SQLite thread persistence—extending it with only a small `system_prompt` override and server-side `"app-studio"` thread filtering.
- **Design System & Libraries (`@wealthfolio/ui`, `react-grid-layout`, `recharts`, `lucide-react`):** Reused Wealthfolio's `Card` primitives, semantic CSS variables (`--card-*`, `--background`, `--chart-1..5`, `.dark`), and `react-grid-layout`.
- **Persistence Layer (`crates/storage-sqlite`):** Reused Diesel + `WriteHandle` actor + SQLite WAL migrations for `StudioRepository`.

---

## 3. Key Assumptions & Trade-Offs

- **Sandboxed `<iframe>` + in-browser Sucrase vs. writing `.tsx` files into `apps/frontend/src/`:** Writing generated files into Vite's `src/` tree would break HMR/TypeScript on syntax errors and fail in compiled production builds. In-browser Sucrase compilation inside `<iframe sandbox="allow-scripts">` works identically in dev and production with zero rebuilds.
- **Curated pre-injected `StudioUI` kit + freeform Tailwind/SVG vs. arbitrary `npm` imports:** Pre-injecting `React`, `Recharts`, `Icons`, and `StudioUI` prevents import hallucinations and ensures Wealthfolio visual consistency while still allowing custom visualizations, inline SVGs, and animations.
- **Read-only Data SDK vs. raw SQL (`execute_query`):** Wealthfolio's SQLite tables store raw activities/quotes while holdings, cost basis, and valuation curves are computed by `crates/core`. Exposing computed read-only APIs ensures financial accuracy and prevents data corruption.
- **Hybrid storage (`vN.tsx` on disk + metadata/path in SQLite):** Keeps `app.db` compact, makes generated artifacts easy to inspect, and maps cleanly to object storage (S3/GCS) in production.
- **Client-applied `<<<SEARCH / >>>REPLACE` patching with full-file fallback:** Reduces token usage and latency for iterative edits while retaining full-code fallback for brand-new apps or structural rewrites.

---

## 4. Limitations of the Prototype

- **Single-user local-first sharing:** Share links (`/studio/shared/:token`) resolve within the local instance; cross-instance sharing uses `.wfapp.json` export/import rather than a cloud directory.
- **Curated runtime dependencies only:** Generated apps cannot install arbitrary npm packages at runtime.
- **Client-side transpilation on load:** Each app transpiles in-browser via Sucrase (~5–20ms) rather than loading pre-compiled immutable JS bundles.
- **Read-only portfolio access:** Generated apps cannot create transactions, execute trades, or modify accounts/targets.
- **Web mode focus:** Built and verified for Wealthfolio Web Mode (desktop Tauri and mobile packaging were out of scope for the 4-hour window).

---

## 5. Reliability & Security Considerations

- **Untrusted code isolation:** Generated code executes strictly inside `<iframe sandbox="allow-scripts">` (opaque origin—no `allow-same-origin`), preventing access to Wealthfolio's host DOM, cookies, `localStorage`, or session state.
- **Strict read-only data boundary:** All data access flows through a whitelisted `postMessage` RPC bridge (`data-bridge.ts`) exposing read-only endpoints only.
- **Server-side secret protection:** AI provider keys (`OPENROUTER_API_KEY`, etc.) and `WF_SECRET_KEY` remain exclusively on the Rust backend.
- **Fault containment & self-healing:** Root and per-widget React ErrorBoundaries prevent crashes from propagating to Wealthfolio and trigger up to 2 silent Auto-Fix retries (*"Fixing errors..."*) instead of displaying raw stack traces.
- **Stream guardrails:** Wealthfolio's prose repetition guard (`stream_hook.rs`) remains active for normal chat while exempting fenced code blocks and `<<<SEARCH` patch blocks so valid JSX/Tailwind streams are not prematurely terminated.
- **Privacy-safe sharing:** Share records snapshot only app metadata, code, and widget layout—never portfolio holdings or transactions.

---

## 6. What I Would Improve With More Time

- **Automated financial & render validation:** Run a fast headless validation check (compile check + empty-portfolio/zero-division/NaN smoke test) before swapping the live preview.
- **Richer Data SDK coverage:** Add historical benchmark comparison, per-account performance summaries (TWR/MWR), and custom taxonomy/sector breakdown endpoints to `window.wealthfolio`.
- **Per-widget regeneration:** Allow clicking a specific widget to refine or regenerate just that widget instead of passing the full file context.
- **App-level export:** Add one-click CSV/PNG export for tables and charts generated inside Studio apps.
- **Unit & E2E test coverage:** Add Vitest tests for `applyStudioResponseToCode`, `data-bridge` normalization, and Playwright E2E tests for the Create → Refine → Publish → Share flow.

---

## 7. Evolving Into a Production-Ready Product

1. **Dedicated Sandbox Origin & Pre-Compiled Bundles:** Compile published `vN.tsx` versions server-side (e.g., via `esbuild`) into immutable, content-addressed JS bundles stored in S3/object storage and served from a separate sandbox subdomain with strict CSP (`connect-src 'none'`).
2. **Multi-Tenant Workspaces & Governance:** Introduce team/org spaces, RBAC (viewer/editor/publisher), approval workflows for sharing certified analytical apps across an investment team, and full audit logging.
3. **Human-in-the-Loop Action Proposals:** Support opt-in "Draft Actions" (e.g., propose rebalancing orders or target allocation updates) that hand off structured proposals to Wealthfolio's native confirmation UI—never executing silent mutations.
4. **Observability & LLM Evals:** Add telemetry for generation latency, Auto-Fix rate, and compilation success rate, plus a continuous golden eval suite measuring financial calculation accuracy and UI quality across models.
