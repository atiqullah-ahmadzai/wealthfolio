-- AI Portfolio App Studio persistence tables
-- Stores user-created interactive widget app metadata, versioned file references (v1.tsx, v2.tsx...),
-- published version pointers, widget layouts, and privacy-safe shares.

CREATE TABLE studio_apps (
    id TEXT NOT NULL PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    layout_preset TEXT,
    code TEXT NOT NULL,
    layout_json TEXT NOT NULL,
    thread_id TEXT,
    pinned_to_sidebar INTEGER NOT NULL DEFAULT 0,
    published_version TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX idx_studio_apps_updated_at ON studio_apps(updated_at DESC);
CREATE INDEX idx_studio_apps_pinned ON studio_apps(pinned_to_sidebar);

CREATE TABLE studio_app_versions (
    id TEXT NOT NULL PRIMARY KEY,
    app_id TEXT NOT NULL REFERENCES studio_apps(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    file_name TEXT,
    prompt_summary TEXT,
    code TEXT NOT NULL,
    layout_json TEXT NOT NULL,
    created_at TEXT NOT NULL
);

CREATE INDEX idx_studio_app_versions_app_id ON studio_app_versions(app_id, version_number DESC);

CREATE TABLE studio_app_shares (
    id TEXT NOT NULL PRIMARY KEY,
    app_id TEXT NOT NULL REFERENCES studio_apps(id) ON DELETE CASCADE,
    share_token TEXT NOT NULL UNIQUE,
    snapshot_name TEXT NOT NULL,
    snapshot_description TEXT,
    snapshot_code TEXT NOT NULL,
    snapshot_layout_json TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
);

CREATE INDEX idx_studio_app_shares_token ON studio_app_shares(share_token);
