from datetime import timedelta
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth.models import Permission
from django.core.management import call_command
from django.db import DatabaseError
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone

from .api_usage import UNMATCHED, add_request
from .models import ApiRequestDaily, User


@override_settings(USAGE_ANALYTICS_ENABLED=False, USAGE_ANALYTICS_RETENTION_DAYS=90)
class ApiUsageTests(TestCase):
    def setUp(self):
        self.day = timezone.now().date()
        self.report = reverse("api-usage-dashboard")
        self.staff = User.objects.create(email="staff@example.test", is_staff=True)
        self.admin = User.objects.create(email="admin@example.test", is_staff=True)
        self.admin.user_permissions.add(Permission.objects.get(codename="view_analyticsevent"))

    def test_counts_calls_with_mobile_analytics_disabled_without_storing_request_details(self):
        for _ in range(2):
            account = uuid4()
            response = self.client.get(
                f"/api/users/{account}/?search=private-search",
                REMOTE_ADDR="192.0.2.123",
            )
            self.assertEqual(response.status_code, 401)
        self.client.get("/api/unrecognized-route/private-path/")
        self.client.get("/privacy/")
        dynamic = ApiRequestDaily.objects.get(endpoint__contains="<uuid:")
        self.assertEqual((dynamic.requests, dynamic.method, dynamic.status_code), (2, "GET", 401))
        self.assertEqual(ApiRequestDaily.objects.get(endpoint=UNMATCHED).status_code, 404)
        self.assertEqual(ApiRequestDaily.objects.count(), 2)

    def test_groups_counts_and_latency_without_losing_repeated_increments(self):
        add_request(self.day, "api/login/", "POST", 200, 24)
        add_request(self.day, "api/login/", "POST", 200, 10)
        add_request(self.day, "api/login/", "POST", 400, 50)
        row = ApiRequestDaily.objects.get(status_code=200)
        self.assertEqual((row.requests, row.total_duration_ms, row.max_duration_ms), (2, 34, 24))
        self.assertEqual(ApiRequestDaily.objects.get(status_code=400).requests, 1)

    def test_reports_filtered_counters_to_authorized_staff(self):
        add_request(self.day, "api/login/", "POST", 200, 20)
        add_request(self.day, "api/login/", "POST", 500, 40)
        add_request(self.day, "api/exercises/", "GET", 200, 10)
        self.assertEqual(self.client.get(self.report).status_code, 302)
        self.client.force_login(self.staff)
        self.assertEqual(self.client.get(self.report).status_code, 403)
        self.client.force_login(self.admin)
        result = self.client.get(self.report, {"endpoint": "login", "method": "POST"})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.context["totals"]["request_total"], 2)
        self.assertEqual(result.context["totals"]["server_errors"], 1)
        self.assertEqual(result.context["average"], 30)
        self.assertContains(result, "api/login/")
        self.assertContains(result, 'aria-current="page">API request report')
        self.assertContains(result, "backend1/analytics.css")
        self.assertContains(result, 'type="date"')
        self.assertNotContains(result, "api/exercises/")

    def test_storage_failure_preserves_original_response(self):
        with patch("backend1.api_usage.add_request", side_effect=DatabaseError("unavailable")):
            response = self.client.get("/api/user/")
        self.assertEqual(response.status_code, 401)

    def test_existing_retention_job_also_prunes_expired_api_counter_rows(self):
        add_request(self.day - timedelta(days=90), "api/login/", "POST", 200, 15)
        add_request(self.day - timedelta(days=89), "api/login/", "POST", 200, 25)
        call_command("prune_usage_analytics")
        self.assertEqual(ApiRequestDaily.objects.get().day, self.day - timedelta(days=89))
