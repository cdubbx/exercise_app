import json
from django.test import TestCase
from .exercise_chat import catalog_snapshot, render_reply
from .models import Exercise


class CatalogGroundingTests(TestCase):
    def setUp(self):
        self.exercise = Exercise.objects.create(name='Library Exact Name')
        self.catalog = catalog_snapshot()

    def output(self, workouts, kind='recommendation', message='Invented exercise name'):
        return {'status': 'completed', 'output': [{'type': 'message', 'content': [{
            'type': 'output_text', 'text': json.dumps({'kind': kind, 'message': message,
                'workouts': workouts, 'day': 'Monday', 'time_of_day': 'Morning'})}]}]}

    def workout(self, **changes):
        return {'catalog_index': 0, 'sets': 3, 'reps': 10, **changes}

    def test_out_of_range_ids_invalid_counts_and_duplicate_selection_fail_closed(self):
        for workouts in ([self.workout(catalog_index=-1)], [self.workout(catalog_index=999)],
                         [self.workout(catalog_index=True)], [self.workout(reps=True)],
                         [self.workout(sets=0)], [self.workout(reps=1001)],
                         [self.workout(), self.workout()], []):
            with self.subTest(workouts=workouts), self.assertRaises(ValueError):
                render_reply(self.output(workouts), self.catalog)

    def test_model_prose_cannot_override_recommendation_or_calendar_names(self):
        for kind in ['recommendation', 'calendar_plan']:
            with self.subTest(kind=kind):
                reply = render_reply(self.output([self.workout()], kind), self.catalog)
                self.assertNotIn('Invented', reply['gpt_response'])
                self.assertIn('Library Exact Name', reply['gpt_response'])
                self.assertEqual(reply['exercises'][0]['id'], str(self.exercise.id))
                if reply['calendar_action']:
                    self.assertEqual(reply['calendar_action']['workouts'][0]['exercise']['name'], 'Library Exact Name')

    def test_deleted_entry_cannot_be_recommended_from_stale_snapshot(self):
        self.exercise.delete()
        with self.assertRaises(ValueError):
            render_reply(self.output([self.workout()]), self.catalog)

    def test_renamed_entry_uses_current_library_name(self):
        self.exercise.name = 'Renamed Library Entry'
        self.exercise.save(update_fields=['name'])
        reply = render_reply(self.output([self.workout()]), self.catalog)
        self.assertIn('Renamed Library Entry', reply['gpt_response'])
        self.assertNotIn('Library Exact Name', reply['gpt_response'])

    def test_empty_library_and_truncated_model_replies_cannot_produce_recommendations(self):
        with self.assertRaises(ValueError):
            render_reply(self.output([self.workout()]), [])
        result = self.output([self.workout()])
        result['status'] = 'incomplete'
        with self.assertRaises(ValueError):
            render_reply(result, self.catalog)
