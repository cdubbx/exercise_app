from django.db import models
from django.contrib.auth.models import AbstractUser
from .managers import CustomerUserManager
from django.conf import settings
import random
from datetime import date, timedelta
from django.utils import timezone
import string
from pgvector.django import VectorField
from uuid import uuid4
import uuid
# Create your models here.
class User(AbstractUser):
    class Meta:
        permissions = [("use_spotify", "Can use the private Spotify feature")]

    email = models.CharField(max_length = 255, unique = True)
    password = models.CharField(max_length = 255)
    username = models.CharField(max_length=255, unique=True, null=True, blank=True)  # Make username optional
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    otp = models.CharField(null=True, blank=True, max_length=255)
    is_social_authenticated = models.BooleanField(default=False, help_text="Indicates if the user logged socially.", blank=True, null=True)
    REQUIRED_FIELDS = []
    created_at = models.DateTimeField(auto_now_add=True, blank=True, null=True, help_text="Adding the create at field")
    USERNAME_FIELD = 'email'
    image_url = models.CharField(max_length=255, blank=True, null=True)
    height = models.DecimalField(max_digits=7, decimal_places=4, null=True, blank=True)
    weight = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    phone_number = models.CharField(max_length=20, blank=True, null=True, unique=True)
    streak = models.IntegerField(default=0)
    is_trainer = models.BooleanField(default=False, blank=True, null=True)
    last_active = models.DateField(null=True, blank=True)
    streak = models.IntegerField(default=0, null=True, blank=True)
    goal_weight = models.DecimalField(max_digits=7, decimal_places=3, null=True, blank=True)
    is_private = models.BooleanField(default=False, null=True, blank=True)
    is_searchable = models.BooleanField(default=False, blank=True, null=True)

    def __str__(self) -> str:
        return self.email
    def update_streak(self):
        today = timezone.localdate()
        if self.last_active is None:
            self.streak = 1
        elif self.last_active == today:
            return self.streak
        elif self.last_active == today - timedelta(days=1):
            self.streak += 1
        else:
            self.streak = 1

        self.last_active = today
        self.save()
        return self.streak

    def make_random_password(self, length=8, allowed_chars=string.ascii_letters + string.digits):
        """Custom password generator"""
        return ''.join(random.choice(allowed_chars) for _ in range(length))

class Exercise(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    name = models.CharField(max_length=255)
    aliases = models.JSONField(blank=True, null=True)
    primaryMuscles = models.JSONField(blank = True, null = True)
    secondaryMuscles = models.JSONField(blank=True, null=True)
    force = models.CharField(max_length=50, blank= True, null = True)
    level = models.CharField(max_length=50, blank= True, null = True)
    mechanic = models.CharField(max_length=50, blank=True, null=True)
    equipment = models.CharField(max_length=50,blank= True , null =True)
    category = models.CharField(max_length=50, blank= True , null = True)
    instructions = models.JSONField(null=True, blank=True)
    description = models.TextField(blank=True, null=True)
    tips = models.JSONField(blank=True, null=True)
    date_created = models.DateTimeField(auto_now_add=True)
    date_updated = models.DateTimeField(auto_now=True)
    img_url = models.JSONField(null=True, blank=True)
    embedding = VectorField(dimensions=1536, null=True, blank=True)  # Assuming you want to use pgvector for embeddings

    def __str__(self):
        return self.name

class UserUploadWorkedouts(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='uploaded_workouts', null=True)
    id = models.UUIDField(primary_key=True, default=uuid4, editable=False)
    name = models.CharField(max_length=255)
    aliases = models.JSONField(blank=True, null=True)
    primaryMuscles = models.JSONField(blank = True, null = True)
    secondaryMuscles = models.JSONField(blank=True, null=True)
    force = models.CharField(max_length=50, blank= True, null = True)
    level = models.CharField(max_length=50, blank= True, null = True)
    mechanic = models.CharField(max_length=50, blank=True, null=True)
    equipment = models.CharField(max_length=50,blank= True,null =True)
    category = models.CharField(max_length=50, blank= True, null = True)
    instructions = models.JSONField(null=True, blank=True)
    description = models.TextField(blank=True, null=True)
    tips = models.JSONField(blank=True, null=True)
    date_created = models.DateTimeField(auto_now_add=True)
    date_updated = models.DateTimeField(auto_now=True)
    img_url = models.JSONField(null=True, blank=True)
    is_public = models.BooleanField(default=False, blank=True, null=True)
    trainer_verified = models.BooleanField(default=False, blank=True, null=True)


    def __str__(self):
        return f"{self.user.email}-{self.name}-uploaded_workout"


class SavedWorkout(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='user_saved')
    exercise = models.ForeignKey(Exercise, on_delete=models.CASCADE, related_name='saved_workouts')
    date_saved = models.DateTimeField(auto_now_add=True)
    reps = models.CharField(max_length=250, null=True, blank=True)

    class Meta:
        unique_together = ('user', 'exercise')  # Optional: ensures a user can't save the same exercise multiple times

    def __str__(self):
        return f"{self.user.email} - {self.exercise.name}"

class PlannedWorkout(models.Model):
    DAYS_OF_WEEK = [
        ('Monday', 'Monday'),
        ('Tuesday', 'Tuesday'),
        ('Wednesday', 'Wednesday'),
        ('Thursday', 'Thursday'),
        ('Friday', 'Friday'),
        ('Saturday', 'Saturday'),
        ('Sunday', 'Sunday'),
    ]
    TIMES_OF_DAY = [
        ('Morning', 'Morning'),
        ('Afternoon', 'Afternoon'),
        ('Evening', 'Evening'),
        ('Anytime', 'Anytime'),
    ]
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='planned_workouts')
    saved_workout = models.ForeignKey(SavedWorkout, on_delete=models.CASCADE, related_name='planned_workouts', null=True, blank=True)
    custom_workout = models.ForeignKey(UserUploadWorkedouts, on_delete=models.CASCADE, null=True, blank=True)
    sets = models.PositiveSmallIntegerField(default=1)

    class Meta:
        constraints = [
            models.CheckConstraint(condition=(models.Q(saved_workout__isnull=False, custom_workout__isnull=True) | models.Q(saved_workout__isnull=True, custom_workout__isnull=False)), name='plan_one_exercise_source'),
            models.UniqueConstraint(fields=['user', 'saved_workout', 'day_of_the_week', 'time_of_day'], name='unique_saved_plan_day_time'),
            models.UniqueConstraint(fields=['user', 'custom_workout', 'day_of_the_week', 'time_of_day'], name='unique_custom_plan_day_time'),
        ]
    day_of_the_week = models.CharField(max_length=9, choices=DAYS_OF_WEEK)
    time_of_day = models.CharField(max_length=10, choices=TIMES_OF_DAY, default='Anytime')
    reps = models.CharField(max_length=255, blank=True, null=True)

    def __str__(self):
        return f"{self.user.email} - {self.saved_workout or self.custom_workout} on {self.day_of_the_week}"

class NowPlayingTrack(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE)
    track_name = models.CharField(max_length=255, null=True, blank=True)
    artist_name = models.CharField(max_length=255, null=True, blank=True)
    album_image_url = models.URLField(blank=True, null=True)
    album_name = models.CharField(max_length=255, null=True, blank=True)
    preview_url = models.URLField(blank=True, null=True)

    def __str__(self):
        return f"{self.user.username} - {self.track_name}"

class SpotifyConnection(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    # Provider credentials are encrypted with a dedicated, server-only Fernet key.
    access_token = models.TextField(blank=True)
    refresh_token = models.TextField(blank=True)
    expires_at = models.DateTimeField(null=True)
    pending_state = models.CharField(max_length=64, blank=True, db_index=True)
    pending_verifier = models.TextField(blank=True)
    pending_expires_at = models.DateTimeField(null=True)


class AnalyticsSession(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    client_id = models.UUIDField()
    first_seen = models.DateTimeField()
    last_seen = models.DateTimeField()

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "client_id"], name="ana_session_user_client"),
        ]
        indexes = [models.Index(fields=["last_seen"], name="ana_session_seen")]


class AnalyticsEvent(models.Model):
    session = models.ForeignKey(AnalyticsSession, on_delete=models.CASCADE, related_name="events")
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)
    client_id = models.UUIDField()
    operation_id = models.UUIDField(null=True, blank=True)
    occurred_at = models.DateTimeField()
    feature = models.CharField(max_length=32)
    action = models.CharField(max_length=16)
    name = models.CharField(max_length=32)
    screen = models.CharField(max_length=32, blank=True)
    app_version = models.CharField(max_length=24)
    platform = models.CharField(max_length=8)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    outcome = models.CharField(max_length=8, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "client_id"], name="ana_event_user_client"),
        ]
        indexes = [
            models.Index(fields=["occurred_at"], name="ana_event_time"),
            models.Index(fields=["user", "occurred_at"], name="ana_event_user_time"),
            models.Index(fields=["feature", "occurred_at"], name="ana_event_feature_time"),
            models.Index(fields=["user", "operation_id"], name="ana_event_user_operation"),
        ]


class ApiRequestDaily(models.Model):
    day = models.DateField()
    endpoint = models.CharField(max_length=200)
    method = models.CharField(max_length=12)
    status_code = models.PositiveSmallIntegerField()
    requests = models.PositiveBigIntegerField(default=0)
    total_duration_ms = models.PositiveBigIntegerField(default=0)
    max_duration_ms = models.PositiveBigIntegerField(default=0)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["day", "endpoint", "method", "status_code"],
                name="api_daily_route_status",
            )
        ]
