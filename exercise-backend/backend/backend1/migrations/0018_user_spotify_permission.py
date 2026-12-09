from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [("backend1", "0017_plannedworkout_time_of_day")]
    operations = [migrations.AlterModelOptions(name="user", options={"permissions": [("use_spotify", "Can use the private Spotify feature")]})]
