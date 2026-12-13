from datetime import datetime, time, timedelta

from django import forms
from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.core.paginator import Paginator
from django.db.models import Count, Exists, F, Max, Min, OuterRef, Q, Sum
from django.db.models.functions import TruncDate
from django.shortcuts import render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.http import require_GET

from .analytics import ACTIONS, EVENT_NAMES, FEATURES, analytics_cutoff
from .models import AnalyticsEvent, User


class DashboardFilters(forms.Form):
    start = forms.DateField(
        required=False, widget=forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
    )
    end = forms.DateField(
        required=False, widget=forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
    )
    user = forms.UUIDField(required=False, label="User ID")
    session = forms.UUIDField(required=False, label="Session ID")
    feature = forms.ChoiceField(required=False, choices=[("", "All"), *((x, x.replace("_", " ").title()) for x in FEATURES)])
    action = forms.ChoiceField(required=False, choices=[("", "All"), *((x, x.replace("_", " ").title()) for x in ACTIONS)])
    event_name = forms.ChoiceField(required=False, choices=[("", "All"), *((x, x.replace("_", " ").title()) for x in EVENT_NAMES)])
    app_version = forms.CharField(required=False, max_length=24)
    platform = forms.ChoiceField(required=False, choices=[("", "All"), ("ios", "iOS"), ("android", "Android")])

    def clean(self):
        data = super().clean()
        if data.get("start") and data.get("end") and data["start"] > data["end"]:
            self.add_error("end", "End must be on or after start.")
        return data


def midnight(day):
    return timezone.make_aware(datetime.combine(day, time.min))


def count_users(events):
    return events.order_by().values("user_id").distinct().count()


def link(request, **filters):
    query = request.GET.copy()
    query.pop("page", None)
    query.update({key: str(value) for key, value in filters.items()})
    return f"{reverse('analytics-dashboard')}?{query.urlencode()}"


@require_GET
def analytics_dashboard(request):
    if not request.user.has_perm("backend1.view_analyticsevent"):
        raise PermissionDenied

    form = DashboardFilters(request.GET)
    cutoff = analytics_cutoff()
    today = timezone.localdate()
    context = {**admin.site.each_context(request), "title": "Usage analytics",
               "form": form, "earliest": timezone.localtime(cutoff).date()}
    if not form.is_valid():
        return render(request, "admin/usage_analytics.html", context, status=400)

    data = form.cleaned_data
    start = max(cutoff, midnight(data["start"])) if data["start"] else cutoff
    last_date = min(today, data["end"]) if data["end"] else today
    end = min(timezone.now(), midnight(last_date + timedelta(days=1)))
    filters = {
        field: data[key] for key, field in {
            "user": "user_id", "session": "session__client_id", "feature": "feature",
            "action": "action", "event_name": "name", "app_version": "app_version", "platform": "platform",
        }.items() if data[key]
    }
    activity = AnalyticsEvent.objects.filter(occurred_at__gte=start, occurred_at__lt=end)
    selected = activity.filter(**filters)
    # A session matches when any event matches. App duration belongs to the session,
    # including when a user drills down by feature or event type.
    matching = selected.order_by().values("session_id").distinct()
    app_time = activity.filter(session_id__in=matching, feature="app", action="active_time")
    duration_ms = app_time.aggregate(total=Sum("duration_ms", default=0))["total"]
    sessions = matching.count()
    active = count_users(selected)
    population = activity.filter(**{key: value for key, value in filters.items() if key not in ("feature", "action", "name")})
    adoption_population = count_users(population)
    starts = selected.filter(action="interacted", operation_id__isnull=False)
    successes = selected.filter(
        user_id=OuterRef("user_id"), operation_id=OuterRef("operation_id"),
        feature=OuterRef("feature"), name=OuterRef("name"), action="completed", outcome="success",
        occurred_at__gte=OuterRef("occurred_at"),
    )
    action_counts = {
        row["feature"]: row for row in starts.annotate(succeeded=Exists(successes)).values("feature").annotate(
            started=Count("operation_id", distinct=True),
            completed=Count("operation_id", filter=Q(succeeded=True), distinct=True),
        )
    }

    def active_in(days):
        return count_users(selected.filter(occurred_at__gte=midnight(last_date - timedelta(days=days - 1))))

    feature_counts = {
        row["feature"]: row for row in selected.filter(feature__in=FEATURES).values("feature").annotate(
            uses=Count("id", filter=Q(action__in=["viewed", "interacted", "completed"])),
            users=Count("user_id", distinct=True),
            duration=Sum("duration_ms", default=0),
        )
    }
    features = []
    for name in (data["feature"],) if data["feature"] else FEATURES:
        row = feature_counts.get(name, {})
        users = row.get("users", 0)
        actions = action_counts.get(name, {})
        features.append({
            "name": name.replace("_", " ").title(), "link": link(request, feature=name),
            "uses": row.get("uses", 0), "users": users,
            "adoption": round(100 * users / adoption_population, 1) if adoption_population else 0,
            "avg_minutes": round(row.get("duration", 0) / users / 60_000, 2) if users else 0,
            "completion": round(100 * actions["completed"] / actions["started"], 1) if actions else None,
        })
    features.sort(key=lambda row: (-row["uses"], row["name"]))
    max_uses = max((row["uses"] for row in features), default=1) or 1

    daily = {row["date"]: row["users"] for row in selected.annotate(date=TruncDate("occurred_at")).values("date").annotate(users=Count("user_id", distinct=True))}
    adoption_daily = {}
    if data["feature"]:
        adoption_daily = {row["date"]: row["users"] for row in population.annotate(
            date=TruncDate("occurred_at")
        ).values("date").annotate(users=Count("user_id", distinct=True))}
    daily_duration = {row["date"]: row["duration"] for row in app_time.annotate(date=TruncDate("occurred_at")).values("date").annotate(duration=Sum("duration_ms"))}
    trends = [{
        "date": day, "users": daily.get(day, 0), "minutes": round(daily_duration.get(day, 0) / 60_000, 1),
        "adoption": round(100 * daily.get(day, 0) / adoption_daily[day], 1) if adoption_daily.get(day) else None,
    } for day in sorted(daily.keys() | daily_duration.keys() | adoption_daily.keys(), reverse=True)]
    first_days = selected.values("user_id").annotate(first=Min("occurred_at"))
    eligible = first_days.filter(first__lt=end - timedelta(days=7)).count()
    # A week-later return means any qualifying activity after seven full days.
    returned = first_days.annotate(last=Max("occurred_at")).filter(
        first__lt=end - timedelta(days=7), last__gte=F("first") + timedelta(days=7),
    ).count()

    timeline = Paginator(selected.select_related("session").order_by("-occurred_at", "-pk"), 50).get_page(request.GET.get("page"))
    for event in timeline:
        event.user_link = link(request, user=event.user_id)
        event.session_link = link(request, user=event.user_id, session=event.session.client_id)
    paging = request.GET.copy()
    paging.pop("page", None)
    context.update({
        "registered": User.objects.count(), "active": active,
        "daily_users": active_in(1), "weekly_users": active_in(7), "monthly_users": active_in(30),
        "sessions": sessions, "total_minutes": round(duration_ms / 60_000, 1),
        "average_minutes": round(duration_ms / sessions / 60_000, 1) if sessions else 0,
        "last_active": selected.aggregate(last=Max("occurred_at"))["last"],
        "retained_users": returned, "eligible_users": eligible,
        "features": features, "max_uses": max_uses, "trends": trends,
        "max_users": max(daily.values(), default=1) or 1,
        "max_minutes": max((row["minutes"] for row in trends), default=1) or 1,
        "timeline": timeline, "paging": paging.urlencode(), "show_adoption": bool(data["feature"]),
        "window_start": timezone.localtime(start).date(), "window_end": last_date,
    })
    return render(request, "admin/usage_analytics.html", context)
