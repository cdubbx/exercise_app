# Exercise Plus API request report

## Outcome

The backend counts requests that reach Django under `/api/` for all app versions. The report is independent of the opt-in mobile feature analytics setting and is available to existing analytics administrators at `/admin/api-usage/`. It is also linked from Usage Analytics in Django admin.

```mermaid
flowchart TD
    A[Call reaches a Django API route] --> B[Measure response status and time]
    B --> C[Use the static route template or unmatched bucket]
    C --> D[Increment the daily PostgreSQL counter]
    D --> E[Show totals and latency in the administrator report]
    D --> F[Remove expired daily rows in the existing retention job]
    B --> G[Return the original API response]
```

## How it works

A row groups requests by UTC day, route template, HTTP method, and response status. The report shows request counts, 4xx and 5xx totals, average and longest Django response times, daily traffic, and endpoint breakdowns. Filter by date, endpoint, method, or status. There are no per-user records, IP addresses, raw paths, query strings, headers, or bodies in these counters. The hosted privacy policy describes service monitoring and the retention period.

Migration `0020_api_request_daily` adds the counter table. Each API response adds one atomic database update. If writing the counter fails, the original API response is returned. Heroku router failures outside Django are outside this report. The existing daily job removes expired rows using the same configurable 90-day default.

## Verification

All 84 Django tests passed on SQLite and PostgreSQL 17 with pgvector. Django reported no pending model changes, and the local PostgreSQL migration applied 0020 over 0019. Local tests cover counting with mobile analytics disabled, route normalization, response-time aggregates, administrator access, filters, storage failures, and retention. This report records traffic from activation onward. Production-scale load was outside these checks.

## Production readback

Heroku release `v124` deployed commit `c397e0f3` and applied `backend1.0020_api_request_daily`. Two live unauthenticated profile calls returned HTTP 401. The corresponding normalized daily counter was present in production PostgreSQL with three calls in total. The report redirected an unauthenticated browser to the Django admin login, and the public privacy page served the new notice. That smoke test verified production counting and the login gate. A signed-in administrator’s browser view was verified in local tests. No store build or submission was changed.
