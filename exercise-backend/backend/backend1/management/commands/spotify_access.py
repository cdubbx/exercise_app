from django.contrib.auth.models import Permission
from django.core.management.base import BaseCommand, CommandError
from backend1.models import User


class Command(BaseCommand):
    help = "Grant or revoke private Spotify access for an Exercise Plus username."

    def add_arguments(self, parser):
        parser.add_argument("username")
        parser.add_argument("--revoke", action="store_true")

    def handle(self, *args, **options):
        try:
            user = User.objects.get(username=options["username"])
        except User.DoesNotExist:
            raise CommandError("No account with that username.")
        permission = Permission.objects.get(content_type__app_label="backend1", content_type__model="user", codename="use_spotify")
        if options["revoke"]:
            user.user_permissions.remove(permission)
        else:
            user.user_permissions.add(permission)
        self.stdout.write("Spotify permission " + ("revoked" if options["revoke"] else "granted") + " for " + user.username)
