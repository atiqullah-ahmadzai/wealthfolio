export interface WidgetLayoutItem {
  i: string;
  x: number;
  y: number;
  w: number;
  h: number;
  minW?: number;
  minH?: number;
}

export type LayoutPresetId =
  | "kpi-chart-table"
  | "simulator-sidebar"
  | "side-by-side"
  | "grid-2x2"
  | "auto";

export interface StudioAppRecord {
  id: string;
  name: string;
  description: string | null;
  layoutPreset: string | null;
  code: string;
  layoutJson: string;
  threadId: string | null;
  pinnedToSidebar: number;
  publishedVersion: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StudioAppVersionRecord {
  id: string;
  appId: string;
  versionNumber: number;
  fileName: string | null;
  promptSummary: string | null;
  code: string;
  layoutJson: string;
  createdAt: string;
}

export interface StudioAppShareRecord {
  id: string;
  appId: string;
  shareToken: string;
  snapshotName: string;
  snapshotDescription: string | null;
  snapshotCode: string;
  snapshotLayoutJson: string;
  isActive: number;
  createdAt: string;
}

export interface StudioChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  reasoning?: string;
  code?: string;
  timestamp: string;
}

export interface SharedAppBundle {
  format: "wealthfolio-studio-app-v1";
  name: string;
  description: string | null;
  layoutPreset: string | null;
  code: string;
  layoutJson: string;
  exportedAt: string;
}
