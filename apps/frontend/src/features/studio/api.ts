import { profileFetch } from "@/features/profiles/session";
import { streamAiChat } from "@/adapters";
import type { AiSendMessageRequest, AiStreamEvent } from "@/features/ai-assistant/types";
import type {
  SharedAppBundle,
  StudioAppRecord,
  StudioAppShareRecord,
  StudioAppVersionRecord,
} from "./types";

const STUDIO_API_BASE = "/api/v1/studio";

export interface StudioSendMessageRequest extends AiSendMessageRequest {
  systemPrompt?: string;
}

export function streamStudioChat(
  request: StudioSendMessageRequest,
  signal?: AbortSignal,
): AsyncGenerator<AiStreamEvent, void, undefined> {
  return streamAiChat(request as AiSendMessageRequest, signal);
}

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let message = res.statusText;
    try {
      const body = (await res.json()) as { error?: string; message?: string };
      message = body.error ?? body.message ?? message;
    } catch {
      // ignore
    }
    throw new Error(message || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function listStudioApps(): Promise<StudioAppRecord[]> {
  const res = await profileFetch(`${STUDIO_API_BASE}/apps`, {
    method: "GET",
    credentials: "same-origin",
  });
  return parseJson<StudioAppRecord[]>(res);
}

export async function getStudioApp(
  id: string,
  options?: { published?: boolean },
): Promise<StudioAppRecord> {
  const qs = options?.published ? "?published=true" : "";
  const res = await profileFetch(`${STUDIO_API_BASE}/apps/${encodeURIComponent(id)}${qs}`, {
    method: "GET",
    credentials: "same-origin",
  });
  return parseJson<StudioAppRecord>(res);
}

export async function publishStudioAppVersion(
  id: string,
  fileName: string,
): Promise<StudioAppRecord> {
  const res = await profileFetch(`${STUDIO_API_BASE}/apps/${encodeURIComponent(id)}/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ fileName }),
  });
  return parseJson<StudioAppRecord>(res);
}

export async function createStudioApp(input: {
  name: string;
  description?: string | null;
  layoutPreset?: string | null;
  code: string;
  layoutJson: string;
  threadId?: string | null;
  pinnedToSidebar?: boolean;
  promptSummary?: string | null;
}): Promise<StudioAppRecord> {
  const res = await profileFetch(`${STUDIO_API_BASE}/apps`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(input),
  });
  return parseJson<StudioAppRecord>(res);
}

export async function updateStudioApp(
  id: string,
  input: {
    name?: string;
    description?: string | null;
    layoutPreset?: string | null;
    code?: string;
    layoutJson?: string;
    threadId?: string | null;
    pinnedToSidebar?: boolean;
    promptSummary?: string | null;
    recordVersion?: boolean;
  },
): Promise<StudioAppRecord> {
  const res = await profileFetch(`${STUDIO_API_BASE}/apps/${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(input),
  });
  return parseJson<StudioAppRecord>(res);
}

export async function deleteStudioApp(id: string): Promise<void> {
  const res = await profileFetch(`${STUDIO_API_BASE}/apps/${encodeURIComponent(id)}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok && res.status !== 204) {
    throw new Error(`Failed to delete app (${res.status})`);
  }
}

export async function listStudioAppVersions(id: string): Promise<StudioAppVersionRecord[]> {
  const res = await profileFetch(`${STUDIO_API_BASE}/apps/${encodeURIComponent(id)}/versions`, {
    method: "GET",
    credentials: "same-origin",
  });
  return parseJson<StudioAppVersionRecord[]>(res);
}

export async function createStudioAppShare(id: string): Promise<StudioAppShareRecord> {
  const res = await profileFetch(`${STUDIO_API_BASE}/apps/${encodeURIComponent(id)}/share`, {
    method: "POST",
    credentials: "same-origin",
  });
  return parseJson<StudioAppShareRecord>(res);
}

export async function getSharedStudioApp(token: string): Promise<StudioAppShareRecord> {
  const res = await profileFetch(`${STUDIO_API_BASE}/shared/${encodeURIComponent(token)}`, {
    method: "GET",
    credentials: "same-origin",
  });
  return parseJson<StudioAppShareRecord>(res);
}

export async function importSharedStudioApp(
  bundle: Pick<SharedAppBundle, "name" | "description" | "layoutPreset" | "code" | "layoutJson">,
): Promise<StudioAppRecord> {
  const res = await profileFetch(`${STUDIO_API_BASE}/import`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(bundle),
  });
  return parseJson<StudioAppRecord>(res);
}
