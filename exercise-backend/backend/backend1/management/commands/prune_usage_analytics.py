from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import Exists, OuterRef

from backend1.analytics import analytics_cutoff
from backend1.models import AnalyticsEvent, AnalyticsSession


class Command(BaseCommand):
    help = "Delete expired usage events and empty expired sessions."

    @transaction.atomic
    def handle(self, *args, **options):
        cutoff = analytics_cutoff()
        events, _ = AnalyticsEvent.objects.filter(occurred_at__lt=cutoff).delete()
        sessions, _ = AnalyticsSession.objects.filter(
            ~Exists(AnalyticsEvent.objects.filter(session_id=OuterRef("pk"))),
            last_seen__lt=cutoff,
        ).delete()
        self.stdout.write(f"Deleted {events} expired events and {sessions} expired sessions.")
