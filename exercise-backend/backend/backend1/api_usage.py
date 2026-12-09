import logging
from time import perf_counter_ns

from django.db import DatabaseError, connection
from django.utils import timezone

from .models import ApiRequestDaily


logger = logging.getLogger(__name__)
METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS", "OTHER")
UNMATCHED = "(unmatched API route)"


class ApiUsageMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if request.path_info != "/api" and not request.path_info.startswith("/api/"):
            return self.get_response(request)

        start = perf_counter_ns()
        response = self.get_response(request)
        duration_ms = (perf_counter_ns() - start) // 1_000_000
        match = getattr(request, "resolver_match", None)
        endpoint = match.route[:200] if match and match.route else UNMATCHED
        method = request.method if request.method in METHODS else "OTHER"
        try:
            add_request(timezone.now().date(), endpoint, method, response.status_code, duration_ms)
        except DatabaseError:
            # A reporting error must never replace the API response.
            logger.warning("Could not update API request counters")
        return response


def add_request(day, endpoint, method, status, duration_ms):
    """Increment the daily counters in a single atomic database statement."""
    table = connection.ops.quote_name(ApiRequestDaily._meta.db_table)
    # PostgreSQL and SQLite both support this upsert and the scalar CASE expression.
    with connection.cursor() as cursor:
        cursor.execute(
            f"""
            INSERT INTO {table} AS counter (
                day, endpoint, method, status_code, requests, total_duration_ms, max_duration_ms
            )
            VALUES (%s, %s, %s, %s, 1, %s, %s)
            ON CONFLICT (day, endpoint, method, status_code) DO UPDATE SET
                requests = counter.requests + 1,
                total_duration_ms = counter.total_duration_ms + excluded.total_duration_ms,
                max_duration_ms = CASE
                    WHEN excluded.max_duration_ms > counter.max_duration_ms
                    THEN excluded.max_duration_ms
                    ELSE counter.max_duration_ms
                END
            """,
            [day, endpoint, method, status, duration_ms, duration_ms],
        )
