from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Exists, OuterRef

from backend1.analytics import analytics_cutoff
from backend1.models import AnalyticsEvent, AnalyticsSession, ApiRequestDaily


class Command(BaseCommand):
    help = "Delete expired usage events, sessions, and daily API request counts."

    @transaction.atomic
    def handle(self, *args, **options):
        cutoff = analytics_cutoff()
        events, _ = AnalyticsEvent.objects.filter(occurred_at__lt=cutoff).delete()
        sessions, _ = AnalyticsSession.objects.filter(
            ~Exists(AnalyticsEvent.objects.filter(session_id=OuterRef("pk"))),
            last_seen__lt=cutoff,
        ).delete()
        earliest_day = (cutoff + timedelta(days=1)).date()
        api_rows, _ = ApiRequestDaily.objects.filter(day__lt=earliest_day).delete()
        self.stdout.write(
            f"Deleted {events} expired events, {sessions} expired sessions, "
            f"and {api_rows} expired daily API counter rows."
        )
