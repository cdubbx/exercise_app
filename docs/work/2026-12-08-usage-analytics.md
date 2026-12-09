# Exercise Plus Usage Analytics

## Implementation

Usage Analytics adds account-scoped, write-only mobile telemetry and an administrator dashboard at `/admin/usage-analytics/`. It uses the approved mobile commit `7c3aa4c6e852cdab3b466753c1b19a605f7c6d49` and the verified Django tree from Heroku release `v121` at `53d6a8c2e04974eb42e23b3c34a93fe302376194`. The Git baseline commit pairs those trees without importing local Phase 2 changes.

```mermaid
flowchart TD
    A[Signed-in app tracks an allowlisted event or foreground time] --> B[Write to the account queue]
    B --> C[Send a bounded authenticated batch]
    C --> D{Django validates each event}
    D -->|Valid| E[Deduplicate and persist by authenticated user]
    D -->|Invalid| F[Return a rejection receipt]
    E --> G[Return an accepted or duplicate receipt]
    F --> H[Remove acknowledged records from the queue]
    G --> H
    C -->|No receipt| I[Retry with backoff]
    I --> C
    E --> J[Admin filters charts and opens user or session history]
    E --> K[Retention job removes expired history]
```

## API and tracking

`POST /api/analytics/events/batch/` accepts a bearer-authenticated JSON object with an `events` array of 1–50 entries, up to 64 KiB. Each entry includes `event_id`, `session_id`, `occurred_at`, `feature`, `action`, `event_name`, `app_version`, and `platform`. Allowlisted optional fields are `screen`, `duration_ms`, `outcome`, and `operation_id`. The response is `{"results":[{"index":0,"status":"accepted"}]}`. Each status is `accepted`, `duplicate`, or `rejected`. Django assigns the owner from the bearer token. The queue retries missing receipts, retains up to 600 events for up to seven days, and clears that account’s pending events on sign-out or account switch.

View events and operation completions use separate names and actions. Paired operation IDs measure completion for supported actions. App and screen timing pauses in the background. Returning after more than five minutes starts a new session. Abrupt termination leaves the last unrecorded interval out of the totals. The mobile baseline exposes workout saving and planning, library search, chatbot use, AI scheduling, custom exercise creation, calendar, profile, settings, and Spotify controls. No active Progress, Articles, or Apple Health screen was found in this baseline. Chat text, health data, exercise content, search text, and credentials are excluded.

## Local use and rollout

- From `exercise-backend/backend`, run `python manage.py migrate` against a development database. Migration `0019_usage_analytics` adds two tables and depends on the production-applied migration `0018_user_spotify_permission`.
- Set `USAGE_ANALYTICS_ENABLED=true` on the test backend and set `USAGE_ANALYTICS_APP_VERSION` to the native marketing version in the React Native build environment. Ingestion and mobile collection are opt-in.
- Use a Django staff account with the `backend1.view_analyticsevent` permission, or a superuser, to open the dashboard. Its trends and individual history share the configured window, 90 days by default. Run `python manage.py prune_usage_analytics` daily to delete expired records.
- Stage the backend and additive migration first. Test old clients, then internal iOS and Android builds. To pause ingestion, disable `USAGE_ANALYTICS_ENABLED`. Rebuild with the mobile version setting empty to disable on-device collection. Preserve the additive schema during an app rollback.

## Verification

The checkout passed TypeScript, 123 React Native tests, 79 Django tests on local SQLite and local PostgreSQL 17 with pgvector, and Django's migration consistency check. The PostgreSQL test also applied migration 0019 on top of 0018 successfully. The automated tests cover transport retry and account scope, the exact five-minute boundary, duplicate receipts, payload validation, authorization, combined filters, completion pairing, and retention. Native builds, visual device checks, and production-scale performance remain unverified. Spring Boot reporting and bulk exercise importing remain planning only. No production migration, deployment, or store upload was performed.
