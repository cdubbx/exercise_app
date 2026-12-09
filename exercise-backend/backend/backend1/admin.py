from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.shortcuts import redirect
from .models import AnalyticsEvent, Exercise, User, SavedWorkout, PlannedWorkout, NowPlayingTrack, UserUploadWorkedouts

admin.site.register(Exercise)
admin.site.register(User)
admin.site.register(SavedWorkout)
admin.site.register(PlannedWorkout)
admin.site.register(NowPlayingTrack)
admin.site.register(UserUploadWorkedouts)


@admin.register(AnalyticsEvent)
class AnalyticsEntry(admin.ModelAdmin):
    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def changelist_view(self, request, extra_context=None):
        if not self.has_view_permission(request):
            raise PermissionDenied
        return redirect("analytics-dashboard")

    def has_view_permission(self, request, obj=None):
        return obj is None and request.user.has_perm("backend1.view_analyticsevent")
