//! AI Portfolio App Studio HTTP API routes.
//!
//! Thin Axum handlers for CRUD on generated apps, version history, and privacy-safe shares.

use std::sync::Arc;

use axum::{
    extract::{Path, Query},
    http::StatusCode,
    routing::{get, post},
    Json, Router,
};
use serde::Deserialize;
use wealthfolio_storage_sqlite::studio::{
    CreateStudioAppInput, StudioAppRecord, StudioAppShareRecord, StudioAppVersionRecord,
    UpdateStudioAppInput,
};

use crate::{
    error::{ApiError, ApiResult},
    main_lib::AppState,
};

async fn list_apps(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
) -> ApiResult<Json<Vec<StudioAppRecord>>> {
    let apps = state
        .studio_repository
        .list_apps()
        .map_err(|e| anyhow::anyhow!(e))?;
    Ok(Json(apps))
}

#[derive(Debug, Deserialize)]
struct GetAppQuery {
    published: Option<bool>,
}

async fn get_app(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Path(id): Path<String>,
    Query(query): Query<GetAppQuery>,
) -> ApiResult<Json<StudioAppRecord>> {
    let app = if query.published.unwrap_or(false) {
        state.studio_repository.get_published_app(&id)
    } else {
        state.studio_repository.get_app(&id)
    }
    .map_err(|e| anyhow::anyhow!(e))?
    .ok_or(ApiError::NotFound)?;
    Ok(Json(app))
}

async fn create_app(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Json(input): Json<CreateStudioAppInput>,
) -> ApiResult<(StatusCode, Json<StudioAppRecord>)> {
    if input.name.trim().is_empty() {
        return Err(ApiError::BadRequest("App name cannot be empty".into()));
    }
    if input.code.trim().is_empty() {
        return Err(ApiError::BadRequest("App code cannot be empty".into()));
    }
    let created = state
        .studio_repository
        .create_app(input)
        .await
        .map_err(|e| anyhow::anyhow!(e))?;
    Ok((StatusCode::CREATED, Json(created)))
}

async fn update_app(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Path(id): Path<String>,
    Json(input): Json<UpdateStudioAppInput>,
) -> ApiResult<Json<StudioAppRecord>> {
    let updated = state
        .studio_repository
        .update_app(&id, input)
        .await
        .map_err(|e| anyhow::anyhow!(e))?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(updated))
}

async fn delete_app(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Path(id): Path<String>,
) -> ApiResult<StatusCode> {
    let deleted = state
        .studio_repository
        .delete_app(&id)
        .await
        .map_err(|e| anyhow::anyhow!(e))?;
    if !deleted {
        return Err(ApiError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn list_versions(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Path(id): Path<String>,
) -> ApiResult<Json<Vec<StudioAppVersionRecord>>> {
    let versions = state
        .studio_repository
        .list_versions(&id)
        .map_err(|e| anyhow::anyhow!(e))?;
    Ok(Json(versions))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PublishVersionBody {
    file_name: String,
}

async fn publish_version(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Path(id): Path<String>,
    Json(body): Json<PublishVersionBody>,
) -> ApiResult<Json<StudioAppRecord>> {
    if body.file_name.trim().is_empty() {
        return Err(ApiError::BadRequest("fileName cannot be empty".into()));
    }
    let updated = state
        .studio_repository
        .publish_version(&id, body.file_name.trim())
        .await
        .map_err(|e| anyhow::anyhow!(e))?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(updated))
}

async fn create_share(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Path(id): Path<String>,
) -> ApiResult<(StatusCode, Json<StudioAppShareRecord>)> {
    let share = state
        .studio_repository
        .create_share(&id)
        .await
        .map_err(|e| anyhow::anyhow!(e))?
        .ok_or(ApiError::NotFound)?;
    Ok((StatusCode::CREATED, Json(share)))
}

async fn get_shared_app(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Path(token): Path<String>,
) -> ApiResult<Json<StudioAppShareRecord>> {
    let share = state
        .studio_repository
        .get_share_by_token(&token)
        .map_err(|e| anyhow::anyhow!(e))?
        .ok_or(ApiError::NotFound)?;
    Ok(Json(share))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ImportSharedAppBody {
    name: String,
    description: Option<String>,
    layout_preset: Option<String>,
    code: String,
    layout_json: String,
}

async fn import_shared_app(
    axum::Extension(state): axum::Extension<Arc<AppState>>,
    Json(body): Json<ImportSharedAppBody>,
) -> ApiResult<(StatusCode, Json<StudioAppRecord>)> {
    if body.name.trim().is_empty() || body.code.trim().is_empty() {
        return Err(ApiError::BadRequest(
            "Imported app must include name and code".into(),
        ));
    }
    let created = state
        .studio_repository
        .create_app(CreateStudioAppInput {
            name: body.name,
            description: body.description,
            layout_preset: body.layout_preset,
            code: body.code,
            layout_json: body.layout_json,
            thread_id: None,
            pinned_to_sidebar: Some(false),
            prompt_summary: Some("Imported from shared app".into()),
        })
        .await
        .map_err(|e| anyhow::anyhow!(e))?;
    Ok((StatusCode::CREATED, Json(created)))
}

pub fn router() -> Router {
    Router::new()
        .route("/studio/apps", get(list_apps).post(create_app))
        .route(
            "/studio/apps/{id}",
            get(get_app).put(update_app).delete(delete_app),
        )
        .route("/studio/apps/{id}/versions", get(list_versions))
        .route("/studio/apps/{id}/publish", post(publish_version))
        .route("/studio/apps/{id}/share", post(create_share))
        .route("/studio/shared/{token}", get(get_shared_app))
        .route("/studio/import", post(import_shared_app))
}
