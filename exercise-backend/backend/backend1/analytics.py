from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import F
from django.db.models.functions import Greatest, Least
from django.utils import timezone
from rest_framework import serializers
from rest_framework.parsers import JSONParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import AnalyticsEvent, AnalyticsSession


FEATURES = (
    "dashboard", "workout_logging", "workout_creation", "workout_plans",
    "exercise_library", "chatbot", "ai_scheduling", "calendar",
    "progress", "articles", "spotify", "apple_health", "custom_exercises",
    "authentication", "profile", "settings",
)
ACTIONS = ("viewed", "interacted", "completed", "active_time")
OPERATIONS = {
    "workout_logging": ("save_workout",),
    "workout_creation": ("create_plan",),
    "workout_plans": ("update_plan",),
    "custom_exercises": ("create_exercise",),
    "chatbot": ("send_message",),
    "ai_scheduling": ("schedule_suggestion",),
    "calendar": ("delete_plan",),
    "exercise_library": ("search_exercises",),
    "spotify": ("play", "pause", "next", "previous"),
}
EVENT_NAMES = ("screen_view", "foreground_time", "sign_in", *(name for names in OPERATIONS.values() for name in names))
SCREENS = (
    "ExplorePage", "Home", "BodyPart", "ExerciseCard", "Calendar",
    "PlannedWorkoutDetail", "EditPlannedWorkout", "SavedExerciseList",
    "SavedExercises", "AddWorkoutScreen", "BotScreen", "Profile",
    "Settings", "Progress", "Articles", "AppleHealth",
)
MAX_BATCH = 50
MAX_BODY_BYTES = 64 * 1024
MAX_EVENT_DURATION_MS = 60_000


def analytics_cutoff(now=None):
    return (now or timezone.now()) - timedelta(days=settings.USAGE_ANALYTICS_RETENTION_DAYS)


class EventSerializer(serializers.Serializer):
    event_id = serializers.UUIDField()
    session_id = serializers.UUIDField()
    operation_id = serializers.UUIDField(required=False)
    occurred_at = serializers.DateTimeField()
    feature = serializers.ChoiceField(choices=(*FEATURES, "app"))
    action = serializers.ChoiceField(choices=ACTIONS)
    event_name = serializers.ChoiceField(choices=EVENT_NAMES, source="name")
    screen = serializers.ChoiceField(choices=SCREENS, required=False)
    app_version = serializers.RegexField(r"^[0-9]+(?:\.[0-9]+){1,3}(?:[-+][0-9A-Za-z.-]+)?$", max_length=24)
    platform = serializers.ChoiceField(choices=("ios", "android"))
    duration_ms = serializers.IntegerField(min_value=1, max_value=MAX_EVENT_DURATION_MS, required=False)
    outcome = serializers.ChoiceField(choices=("success", "failure"), required=False)

    def to_internal_value(self, data):
        if isinstance(data, dict) and set(data) - set(self.fields):
            raise serializers.ValidationError("Unknown event fields.")
        return super().to_internal_value(data)

    def validate(self, data):
        now = self.context["now"]
        if not analytics_cutoff(now) <= data["occurred_at"] <= now + timedelta(minutes=5):
            raise serializers.ValidationError("Timestamp is outside the accepted window.")
        feature, action, name = data["feature"], data["action"], data["name"]
        expected = {
            "viewed": ("screen_view",),
            "active_time": ("foreground_time",),
        }.get(action, ("sign_in",) if feature == "authentication" else OPERATIONS.get(feature, ()))
        if name not in expected:
            raise serializers.ValidationError("The event name does not match its feature and action.")
        timed = action == "active_time"
        if timed != ("duration_ms" in data) or (timed and "outcome" in data):
            raise serializers.ValidationError("Only active time events carry a duration.")
        if "operation_id" in data and data["action"] not in ("interacted", "completed"):
            raise serializers.ValidationError("Only interactions and completions can be paired.")
        if data["feature"] == "app" and (not timed or "screen" in data):
            raise serializers.ValidationError("App events carry foreground time only.")
        if data["feature"] == "authentication" and (
            data["action"], data.get("outcome")
        ) != ("completed", "success"):
            raise serializers.ValidationError("Only successful sign-ins are collected.")
        return data


class EventBatchView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [JSONParser]

    def post(self, request):
        if not settings.USAGE_ANALYTICS_ENABLED:
            return Response({"detail": "Analytics collection is disabled."}, status=503)
        if len(request.body) > MAX_BODY_BYTES:
            return Response({"detail": "Batch is too large."}, status=413)
        if not isinstance(request.data, dict) or set(request.data) != {"events"}:
            return Response({"detail": "Expected an events list."}, status=400)
        batch = request.data["events"]
        if not isinstance(batch, list) or not 1 <= len(batch) <= MAX_BATCH:
            return Response({"detail": f"Provide 1 to {MAX_BATCH} events."}, status=400)

        now = timezone.now()
        results = []
        for index, event in enumerate(batch):
            serializer = EventSerializer(data=event, context={"now": now})
            if not serializer.is_valid():
                results.append({"index": index, "status": "rejected"})
                continue
            result = save_event(request.user, serializer.validated_data)
            results.append({"index": index, "status": result})
        return Response({"results": results})


@transaction.atomic
def save_event(user, values):
    fields = values.copy()
    event_id = fields.pop("event_id")
    session_id = fields.pop("session_id")
    if AnalyticsEvent.objects.filter(user=user, client_id=event_id).exists():
        return "duplicate"
    occurred = min(fields["occurred_at"], timezone.now())
    fields["occurred_at"] = occurred
    session, _ = AnalyticsSession.objects.get_or_create(
        user=user, client_id=session_id,
        defaults={"first_seen": occurred, "last_seen": occurred},
    )
    _, created = AnalyticsEvent.objects.get_or_create(
        user=user, client_id=event_id, defaults={**fields, "session": session},
    )
    if created:
        AnalyticsSession.objects.filter(pk=session.pk).update(
            first_seen=Least(F("first_seen"), occurred),
            last_seen=Greatest(F("last_seen"), occurred),
        )
    return "accepted" if created else "duplicate"
