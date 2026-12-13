from datetime import timedelta

from django import forms
from django.conf import settings
from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.core.paginator import Paginator
from django.db.models import Max, Q, Sum
from django.shortcuts import render
from django.utils import timezone
from django.views.decorators.http import require_GET

from .api_usage import METHODS
from .models import ApiRequestDaily


class ApiUsageFilters(forms.Form):
    start = forms.DateField(
        required=False, widget=forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
    )
    end = forms.DateField(
        required=False, widget=forms.DateInput(format="%Y-%m-%d", attrs={"type": "date"}),
    )
    endpoint = forms.CharField(required=False, max_length=200, label="Endpoint contains")
    method = forms.ChoiceField(required=False, choices=[("", "All"), *((method, method) for method in METHODS)])
    status = forms.IntegerField(required=False, min_value=100, max_value=599, label="HTTP status")

    def clean(self):
        data = super().clean()
        if data.get("start") and data.get("end") and data["start"] > data["end"]:
            self.add_error("end", "End must be on or after start.")
        return data


@require_GET
def api_usage_dashboard(request):
    if not request.user.has_perm("backend1.view_analyticsevent"):
        raise PermissionDenied

    now = timezone.now().date()
    earliest = now - timedelta(days=settings.USAGE_ANALYTICS_RETENTION_DAYS - 1)
    form = ApiUsageFilters(request.GET)
    context = {**admin.site.each_context(request), "title": "API request report",
               "form": form, "earliest": earliest}
    if not form.is_valid():
        return render(request, "admin/api_usage.html", context, status=400)

    data = form.cleaned_data
    end = min(now, data["end"]) if data["end"] else now
    default_start = end - timedelta(days=6) if end > earliest else earliest
    start = max(earliest, data["start"] or default_start)
    filters = {field: data[key] for key, field in {
        "endpoint": "endpoint__icontains", "method": "method", "status": "status_code",
    }.items() if data[key]}
    selected = ApiRequestDaily.objects.filter(day__range=(start, end), **filters)
    totals = selected.aggregate(
        request_total=Sum("requests", default=0),
        client_errors=Sum("requests", filter=Q(status_code__gte=400, status_code__lt=500), default=0),
        server_errors=Sum("requests", filter=Q(status_code__gte=500), default=0),
        duration=Sum("total_duration_ms", default=0),
        peak=Max("max_duration_ms", default=0),
    )
    routes = selected.values("endpoint", "method", "status_code").annotate(
        count=Sum("requests"), duration=Sum("total_duration_ms"), peak=Max("max_duration_ms"),
    ).order_by("-count", "endpoint", "method", "status_code")
    route_page = Paginator(routes, 50).get_page(request.GET.get("page"))
    for row in route_page:
        row["average"] = round(row["duration"] / row["count"], 1)
    daily = list(selected.values("day").annotate(count=Sum("requests")).order_by("day"))
    paging = request.GET.copy()
    paging.pop("page", None)
    context.update(totals=totals, start=start, end=end, routes=route_page, daily=daily,
                   peak_daily=max((row["count"] for row in daily), default=1),
                   average=round(totals["duration"] / totals["request_total"], 1) if totals["request_total"] else 0,
                   paging=paging.urlencode())
    return render(request, "admin/api_usage.html", context)
