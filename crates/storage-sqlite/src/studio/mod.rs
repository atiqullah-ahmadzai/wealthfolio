//! AI Portfolio App Studio storage module.
//!
//! Persists generated app metadata, version references (`v1.tsx`, `v2.tsx`, ...),
//! published version pointers, widget layouts, and privacy-safe shares in SQLite,
//! while storing each version's TSX source file under `<profile_dir>/studio-apps/<app_id>/`.

use chrono::Utc;
use diesel::prelude::*;
use diesel::r2d2::{self, Pool};
use diesel::SqliteConnection;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use uuid::Uuid;

use wealthfolio_core::Result;

use crate::db::{get_connection, WriteHandle};
use crate::errors::StorageError;
use crate::schema::{studio_app_shares, studio_app_versions, studio_apps};

const FILE_REF_PREFIX: &str = "file:";
const MAX_VERSIONS_PER_APP: usize = 10;

#[derive(Debug, Clone, Serialize, Deserialize, Queryable, Selectable, Insertable, AsChangeset)]
#[diesel(table_name = studio_apps)]
#[serde(rename_all = "camelCase")]
pub struct StudioAppRecord {
    pub id: String,
    pub name: String,
    pub description: Option<String>,
    pub layout_preset: Option<String>,
    pub code: String,
    pub layout_json: String,
    pub thread_id: Option<String>,
    pub pinned_to_sidebar: i32,
    pub published_version: Option<String>,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Queryable, Selectable, Insertable)]
#[diesel(table_name = studio_app_versions)]
#[serde(rename_all = "camelCase")]
pub struct StudioAppVersionRecord {
    pub id: String,
    pub app_id: String,
    pub version_number: i32,
    pub file_name: Option<String>,
    pub prompt_summary: Option<String>,
    pub code: String,
    pub layout_json: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Queryable, Selectable, Insertable)]
#[diesel(table_name = studio_app_shares)]
#[serde(rename_all = "camelCase")]
pub struct StudioAppShareRecord {
    pub id: String,
    pub app_id: String,
    pub share_token: String,
    pub snapshot_name: String,
    pub snapshot_description: Option<String>,
    pub snapshot_code: String,
    pub snapshot_layout_json: String,
    pub is_active: i32,
    pub created_at: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateStudioAppInput {
    pub name: String,
    pub description: Option<String>,
    pub layout_preset: Option<String>,
    pub code: String,
    pub layout_json: String,
    pub thread_id: Option<String>,
    pub pinned_to_sidebar: Option<bool>,
    pub prompt_summary: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStudioAppInput {
    pub name: Option<String>,
    pub description: Option<String>,
    pub layout_preset: Option<String>,
    pub code: Option<String>,
    pub layout_json: Option<String>,
    pub thread_id: Option<String>,
    pub pinned_to_sidebar: Option<bool>,
    pub published_version: Option<String>,
    pub prompt_summary: Option<String>,
    pub record_version: Option<bool>,
}

pub struct StudioRepository {
    pool: Arc<Pool<r2d2::ConnectionManager<SqliteConnection>>>,
    writer: WriteHandle,
    apps_dir: PathBuf,
}

impl StudioRepository {
    pub fn new(
        pool: Arc<Pool<r2d2::ConnectionManager<SqliteConnection>>>,
        writer: WriteHandle,
        apps_dir: PathBuf,
    ) -> Self {
        let _ = fs::create_dir_all(&apps_dir);
        let repo = Self {
            pool,
            writer,
            apps_dir,
        };
        repo.ensure_local_columns();
        repo
    }

    /// Idempotently add `published_version` and `file_name` if an existing local DB
    /// ran the initial migration before those columns were added.
    fn ensure_local_columns(&self) {
        if let Ok(mut conn) = get_connection(&self.pool) {
            let _ = diesel::sql_query(
                "ALTER TABLE studio_apps ADD COLUMN published_version TEXT",
            )
            .execute(&mut conn);
            let _ = diesel::sql_query(
                "ALTER TABLE studio_app_versions ADD COLUMN file_name TEXT",
            )
            .execute(&mut conn);
        }
    }

    fn version_file_path(&self, app_id: &str, file_name: &str) -> PathBuf {
        let safe_name = Path::new(file_name)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("v1.tsx");
        self.apps_dir.join(app_id).join(safe_name)
    }

    fn write_version_file(&self, app_id: &str, file_name: &str, source_code: &str) -> Result<String> {
        let app_dir = self.apps_dir.join(app_id);
        fs::create_dir_all(&app_dir).map_err(|e| {
            wealthfolio_core::Error::ConfigIO(format!("Failed to create studio app directory: {e}"))
        })?;
        let full_path = self.version_file_path(app_id, file_name);
        fs::write(&full_path, source_code).map_err(|e| {
            wealthfolio_core::Error::ConfigIO(format!("Failed to write version file: {e}"))
        })?;
        Ok(format!("{FILE_REF_PREFIX}{app_id}/{file_name}"))
    }

    fn resolve_code(&self, stored_code: &str) -> String {
        if let Some(rel) = stored_code.strip_prefix(FILE_REF_PREFIX) {
            let mut parts = rel.splitn(2, '/');
            if let (Some(app_id), Some(file_name)) = (parts.next(), parts.next()) {
                let full_path = self.version_file_path(app_id, file_name);
                if let Ok(contents) = fs::read_to_string(&full_path) {
                    return contents;
                }
            }
        }
        stored_code.to_string()
    }

    fn hydrate_app(&self, mut record: StudioAppRecord) -> StudioAppRecord {
        record.code = self.resolve_code(&record.code);
        record
    }

    fn hydrate_version(&self, mut record: StudioAppVersionRecord) -> StudioAppVersionRecord {
        record.code = self.resolve_code(&record.code);
        if record.file_name.is_none() {
            record.file_name = Some(format!("v{}.tsx", record.version_number));
        }
        record
    }

    pub fn list_apps(&self) -> Result<Vec<StudioAppRecord>> {
        let mut conn = get_connection(&self.pool)?;
        let rows = studio_apps::table
            .order(studio_apps::updated_at.desc())
            .load::<StudioAppRecord>(&mut conn)
            .map_err(StorageError::from)?;
        Ok(rows.into_iter().map(|r| self.hydrate_app(r)).collect())
    }

    pub fn get_app(&self, app_id: &str) -> Result<Option<StudioAppRecord>> {
        let mut conn = get_connection(&self.pool)?;
        let row = studio_apps::table
            .find(app_id)
            .first::<StudioAppRecord>(&mut conn)
            .optional()
            .map_err(StorageError::from)?;
        Ok(row.map(|r| self.hydrate_app(r)))
    }

    /// Load the published version of an app (if `published_version` is set),
    /// otherwise fall back to the latest working version.
    pub fn get_published_app(&self, app_id: &str) -> Result<Option<StudioAppRecord>> {
        let mut conn = get_connection(&self.pool)?;
        let app = match studio_apps::table
            .find(app_id)
            .first::<StudioAppRecord>(&mut conn)
            .optional()
            .map_err(StorageError::from)?
        {
            Some(a) => a,
            None => return Ok(None),
        };

        if let Some(ref pub_file) = app.published_version {
            // Try matching version record by file_name or version number
            let versions = studio_app_versions::table
                .filter(studio_app_versions::app_id.eq(app_id))
                .order(studio_app_versions::version_number.desc())
                .load::<StudioAppVersionRecord>(&mut conn)
                .map_err(StorageError::from)?;

            if let Some(matched) = versions.into_iter().find(|v| {
                v.file_name.as_deref() == Some(pub_file.as_str())
                    || format!("v{}.tsx", v.version_number) == *pub_file
            }) {
                let mut out = app;
                out.code = self.resolve_code(&matched.code);
                out.layout_json = matched.layout_json;
                return Ok(Some(out));
            }

            // Fallback: read the file directly from disk if present
            let direct_path = self.version_file_path(app_id, pub_file);
            if let Ok(contents) = fs::read_to_string(direct_path) {
                let mut out = app;
                out.code = contents;
                return Ok(Some(out));
            }
        }

        Ok(Some(self.hydrate_app(app)))
    }

    pub fn list_versions(&self, target_app_id: &str) -> Result<Vec<StudioAppVersionRecord>> {
        let mut conn = get_connection(&self.pool)?;
        let rows = studio_app_versions::table
            .filter(studio_app_versions::app_id.eq(target_app_id))
            .order(studio_app_versions::version_number.desc())
            .load::<StudioAppVersionRecord>(&mut conn)
            .map_err(StorageError::from)?;
        Ok(rows.into_iter().map(|r| self.hydrate_version(r)).collect())
    }

    pub async fn create_app(&self, input: CreateStudioAppInput) -> Result<StudioAppRecord> {
        let now = Utc::now().to_rfc3339();
        let id = Uuid::new_v4().to_string();
        let file_name = "v1.tsx".to_string();
        let file_ref = self.write_version_file(&id, &file_name, &input.code)?;

        let record_db = StudioAppRecord {
            id: id.clone(),
            name: input.name,
            description: input.description,
            layout_preset: input.layout_preset,
            code: file_ref.clone(),
            layout_json: input.layout_json.clone(),
            thread_id: input.thread_id,
            pinned_to_sidebar: if input.pinned_to_sidebar.unwrap_or(false) {
                1
            } else {
                0
            },
            published_version: Some(file_name.clone()),
            created_at: now.clone(),
            updated_at: now.clone(),
        };
        let version = StudioAppVersionRecord {
            id: Uuid::new_v4().to_string(),
            app_id: id,
            version_number: 1,
            file_name: Some(file_name),
            prompt_summary: input.prompt_summary,
            code: file_ref,
            layout_json: input.layout_json,
            created_at: now,
        };

        let mut record_out = record_db.clone();
        record_out.code = input.code;

        self.writer
            .exec(move |conn: &mut SqliteConnection| -> Result<()> {
                diesel::insert_into(studio_apps::table)
                    .values(&record_db)
                    .execute(conn)
                    .map_err(StorageError::from)?;
                diesel::insert_into(studio_app_versions::table)
                    .values(&version)
                    .execute(conn)
                    .map_err(StorageError::from)?;
                Ok(())
            })
            .await?;

        Ok(record_out)
    }

    pub async fn update_app(
        &self,
        app_id: &str,
        input: UpdateStudioAppInput,
    ) -> Result<Option<StudioAppRecord>> {
        let existing_raw = {
            let mut conn = get_connection(&self.pool)?;
            studio_apps::table
                .find(app_id)
                .first::<StudioAppRecord>(&mut conn)
                .optional()
                .map_err(StorageError::from)?
        };
        let existing = match existing_raw {
            Some(app) => app,
            None => return Ok(None),
        };

        let existing_resolved_code = self.resolve_code(&existing.code);
        let now = Utc::now().to_rfc3339();
        let code_changed = input
            .code
            .as_ref()
            .is_some_and(|next| next != &existing_resolved_code);
        let should_record_version = input.record_version.unwrap_or(code_changed);

        let next_resolved_code = input.code.unwrap_or(existing_resolved_code);
        let next_layout_json = input.layout_json.unwrap_or(existing.layout_json);

        let mut next_stored_code = existing.code.clone();
        let mut new_version_record: Option<StudioAppVersionRecord> = None;

        if should_record_version {
            let max_version: Option<i32> = {
                let mut conn = get_connection(&self.pool)?;
                studio_app_versions::table
                    .filter(studio_app_versions::app_id.eq(app_id))
                    .select(diesel::dsl::max(studio_app_versions::version_number))
                    .first(&mut conn)
                    .map_err(StorageError::from)?
            };
            let next_ver_num = max_version.unwrap_or(0) + 1;
            let file_name = format!("v{next_ver_num}.tsx");
            let file_ref = self.write_version_file(app_id, &file_name, &next_resolved_code)?;
            next_stored_code = file_ref.clone();

            new_version_record = Some(StudioAppVersionRecord {
                id: Uuid::new_v4().to_string(),
                app_id: app_id.to_string(),
                version_number: next_ver_num,
                file_name: Some(file_name),
                prompt_summary: input.prompt_summary,
                code: file_ref,
                layout_json: next_layout_json.clone(),
                created_at: now.clone(),
            });
        } else if code_changed {
            // Switching active working view to an existing version's code without adding a version
            let matched_file_ref: Option<String> = {
                let versions = self.list_versions(app_id)?;
                versions
                    .into_iter()
                    .find(|v| v.code == next_resolved_code)
                    .and_then(|v| v.file_name)
                    .map(|fname| format!("{FILE_REF_PREFIX}{app_id}/{fname}"))
            };
            if let Some(ref_str) = matched_file_ref {
                next_stored_code = ref_str;
            }
        }

        let updated_db = StudioAppRecord {
            id: existing.id.clone(),
            name: input.name.unwrap_or(existing.name),
            description: input.description.or(existing.description),
            layout_preset: input.layout_preset.or(existing.layout_preset),
            code: next_stored_code,
            layout_json: next_layout_json,
            thread_id: input.thread_id.or(existing.thread_id),
            pinned_to_sidebar: input
                .pinned_to_sidebar
                .map(|b| if b { 1 } else { 0 })
                .unwrap_or(existing.pinned_to_sidebar),
            published_version: input.published_version.or(existing.published_version),
            created_at: existing.created_at,
            updated_at: now,
        };

        let mut updated_out = updated_db.clone();
        updated_out.code = next_resolved_code;
        let app_id_owned = existing.id.clone();
        let published_file_guard = updated_db.published_version.clone();
        let apps_dir_for_prune = self.apps_dir.clone();

        self.writer
            .exec(move |conn: &mut SqliteConnection| -> Result<()> {
                diesel::update(studio_apps::table.find(&app_id_owned))
                    .set(&updated_db)
                    .execute(conn)
                    .map_err(StorageError::from)?;

                if let Some(version) = new_version_record {
                    diesel::insert_into(studio_app_versions::table)
                        .values(&version)
                        .execute(conn)
                        .map_err(StorageError::from)?;

                    // Keep only the latest MAX_VERSIONS_PER_APP versions (preserving published_version)
                    let all_versions = studio_app_versions::table
                        .filter(studio_app_versions::app_id.eq(&app_id_owned))
                        .order(studio_app_versions::version_number.desc())
                        .load::<StudioAppVersionRecord>(conn)
                        .map_err(StorageError::from)?;

                    if all_versions.len() > MAX_VERSIONS_PER_APP {
                        for old in all_versions.into_iter().skip(MAX_VERSIONS_PER_APP) {
                            let fname = old
                                .file_name
                                .clone()
                                .unwrap_or_else(|| format!("v{}.tsx", old.version_number));
                            if published_file_guard.as_deref() == Some(fname.as_str()) {
                                continue;
                            }
                            let _ = diesel::delete(studio_app_versions::table.find(&old.id))
                                .execute(conn);
                            let safe_name = Path::new(&fname)
                                .file_name()
                                .and_then(|n| n.to_str())
                                .unwrap_or(&fname);
                            let _ = fs::remove_file(
                                apps_dir_for_prune.join(&app_id_owned).join(safe_name),
                            );
                        }
                    }
                }

                Ok(())
            })
            .await?;

        Ok(Some(updated_out))
    }

    pub async fn publish_version(
        &self,
        app_id: &str,
        file_name: &str,
    ) -> Result<Option<StudioAppRecord>> {
        let safe_name = Path::new(file_name)
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or(file_name)
            .to_string();

        self.update_app(
            app_id,
            UpdateStudioAppInput {
                name: None,
                description: None,
                layout_preset: None,
                code: None,
                layout_json: None,
                thread_id: None,
                pinned_to_sidebar: None,
                published_version: Some(safe_name),
                prompt_summary: None,
                record_version: Some(false),
            },
        )
        .await
    }

    pub async fn delete_app(&self, app_id: &str) -> Result<bool> {
        let app_id_owned = app_id.to_string();
        let deleted = self
            .writer
            .exec(move |conn: &mut SqliteConnection| -> Result<usize> {
                let count = diesel::delete(studio_apps::table.find(&app_id_owned))
                    .execute(conn)
                    .map_err(StorageError::from)?;
                Ok(count)
            })
            .await?;

        if deleted > 0 {
            let app_dir = self.apps_dir.join(app_id);
            let _ = fs::remove_dir_all(app_dir);
        }

        Ok(deleted > 0)
    }

    pub async fn create_share(&self, app_id: &str) -> Result<Option<StudioAppShareRecord>> {
        // Share the published version (falls back to latest if none published)
        let app = match self.get_published_app(app_id)? {
            Some(a) => a,
            None => return Ok(None),
        };

        let share = StudioAppShareRecord {
            id: Uuid::new_v4().to_string(),
            app_id: app.id,
            share_token: Uuid::new_v4().simple().to_string(),
            snapshot_name: app.name,
            snapshot_description: app.description,
            snapshot_code: app.code,
            snapshot_layout_json: app.layout_json,
            is_active: 1,
            created_at: Utc::now().to_rfc3339(),
        };
        let share_out = share.clone();

        self.writer
            .exec(move |conn: &mut SqliteConnection| -> Result<()> {
                diesel::insert_into(studio_app_shares::table)
                    .values(&share)
                    .execute(conn)
                    .map_err(StorageError::from)?;
                Ok(())
            })
            .await?;

        Ok(Some(share_out))
    }

    pub fn get_share_by_token(&self, token: &str) -> Result<Option<StudioAppShareRecord>> {
        let mut conn = get_connection(&self.pool)?;
        let row = studio_app_shares::table
            .filter(studio_app_shares::share_token.eq(token))
            .filter(studio_app_shares::is_active.eq(1))
            .first::<StudioAppShareRecord>(&mut conn)
            .optional()
            .map_err(StorageError::from)?;
        Ok(row)
    }
}
