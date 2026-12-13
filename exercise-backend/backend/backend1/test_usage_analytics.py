from datetime import timedelta
from uuid import uuid4

from django.contrib.auth.models import Permission
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from .models import AnalyticsEvent, AnalyticsSession, User


@override_settings(USAGE_ANALYTICS_ENABLED=True, USAGE_ANALYTICS_RETENTION_DAYS=90)
class AnalyticsTests(TestCase):
    def setUp(self):
        self.user = User.objects.create(email="user@example.test")
        self.other = User.objects.create(email="other@example.test")
        self.admin = User.objects.create(email="admin@example.test", is_staff=True)
        self.admin.user_permissions.add(Permission.objects.get(codename="view_analyticsevent"))
        self.api = APIClient()
        self.url = reverse("analytics-event-batch")
        self.dashboard = reverse("analytics-dashboard")
        self.session = uuid4()

    def event(self, **kwargs):
        action = kwargs.get("action", "viewed")
        name = {"viewed": "screen_view", "active_time": "foreground_time"}.get(
            action, "sign_in" if kwargs.get("feature") == "authentication" else "delete_plan",
        )
        return {
            "event_id": str(uuid4()), "session_id": str(self.session),
            "occurred_at": timezone.now().isoformat(), "feature": "calendar",
            "action": "viewed", "event_name": name, "screen": "Calendar", "platform": "ios",
            "app_version": "1.1", **kwargs,
        }

    def submit(self, *events, account=None):
        self.api.force_authenticate(user=account or self.user)
        return self.api.post(self.url, {"events": events}, format="json")

    def test_ingestion_requires_sign_in_and_rejects_client_identity(self):
        self.assertEqual(self.api.post(self.url, {"events": [self.event()]}, format="json").status_code, 401)
        good = self.event()
        invalid = self.event(user_id=str(self.other.pk))
        response = self.submit(good, invalid, good)
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["status"] for row in response.data["results"]], ["accepted", "rejected", "duplicate"])
        self.assertEqual(AnalyticsEvent.objects.get().user, self.user)
        self.assertEqual(AnalyticsSession.objects.get().user, self.user)
        self.assertEqual(self.submit(good, account=self.other).data["results"][0]["status"], "accepted")
        self.assertEqual(AnalyticsEvent.objects.count(), 2)

    def test_rejects_unknown_and_oversized_payloads_and_expired_events(self):
        rejected = [
            self.event(feature="free text"),
            self.event(app_version="arbitrary payload"),
            self.event(duration_ms=10),
            self.event(action="active_time", duration_ms=60_001),
            self.event(feature="authentication", action="completed", outcome="failure"),
            self.event(occurred_at=(timezone.now() - timedelta(days=91)).isoformat()),
        ]
        self.assertTrue(all(row["status"] == "rejected" for row in self.submit(*rejected).data["results"]))
        self.assertEqual(self.submit(*[self.event() for _ in range(51)]).status_code, 400)
        self.assertEqual(self.submit(self.event(screen="a" * 70_000)).status_code, 413)
        self.assertEqual(AnalyticsEvent.objects.count(), 0)

    def test_dashboard_filters_access_completion_and_session_time(self):
        operation = str(uuid4())
        payload = [
            self.event(action="interacted", operation_id=operation),
            self.event(action="completed", outcome="success", operation_id=operation),
            self.event(action="completed", outcome="success", operation_id=str(uuid4())),
            self.event(action="active_time", duration_ms=30_000, feature="app"),
        ]
        payload[-1].pop("screen")
        self.submit(*payload)
        self.submit(self.event(platform="android"), account=self.other)
        self.assertEqual(self.client.get(self.dashboard).status_code, 302)
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(self.dashboard).status_code, 302)
        staff_without_access = User.objects.create(email="staff@example.test", is_staff=True)
        self.client.force_login(staff_without_access)
        self.assertEqual(self.client.get(self.dashboard).status_code, 403)
        self.client.force_login(self.admin)
        response = self.client.get(self.dashboard, {"user": self.user.pk, "platform": "ios", "feature": "calendar"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context["active"], 1)
        self.assertEqual(response.context["sessions"], 1)
        self.assertEqual(response.context["total_minutes"], 0.5)
        self.assertEqual(response.context["features"][0]["completion"], 100)
        self.assertEqual(len(response.context["timeline"]), 3)
        self.assertContains(response, "Daily activity and duration and feature adoption")
        self.assertContains(response, 'aria-current="page">Usage analytics')
        self.assertContains(response, "backend1/analytics.css")
        self.assertContains(response, 'type="date"')
        self.assertEqual(self.client.get(self.dashboard, {"user": "bad"}).status_code, 400)

    def test_expired_history_is_hidden_and_pruned(self):
        self.submit(self.event())
        stamp = timezone.now() - timedelta(days=91)
        AnalyticsEvent.objects.update(occurred_at=stamp)
        AnalyticsSession.objects.update(first_seen=stamp, last_seen=stamp)
        self.client.force_login(self.admin)
        self.assertEqual(self.client.get(self.dashboard).context["active"], 0)
        call_command("prune_usage_analytics")
        self.assertEqual(AnalyticsEvent.objects.count(), 0)
        self.assertEqual(AnalyticsSession.objects.count(), 0)

    @override_settings(USAGE_ANALYTICS_ENABLED=False)
    def test_ingestion_switch(self):
        self.assertEqual(self.submit(self.event()).status_code, 503)
        self.assertFalse(AnalyticsEvent.objects.exists())
