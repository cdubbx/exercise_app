"""Ground coach recommendations in a request-local snapshot of the public library."""
import json

from .models import Exercise, PlannedWorkout
from .serializers import ExerciseSerializer


def catalog_snapshot():
    return list(Exercise.objects.order_by('name', 'id').values(
        'id', 'name', 'primaryMuscles', 'equipment', 'level'))


def response_format(catalog):
    return {'format': {'type': 'json_schema', 'name': 'library_coach_reply', 'strict': True, 'schema': {
        'type': 'object', 'additionalProperties': False,
        'properties': {
            'kind': {'type': 'string', 'enum': ['guidance', 'recommendation', 'calendar_plan']},
            'message': {'type': 'string', 'description': 'General guidance or a clarifying question only. Never put exercise recommendations or exercise names here; put every suggested exercise in workouts.'},
            'workouts': {'type': 'array', 'maxItems': 8, 'items': {
                'type': 'object', 'additionalProperties': False,
                'properties': {
                    'catalog_index': {'type': 'integer', 'minimum': 0, 'maximum': max(len(catalog) - 1, 0)},
                    'reps': {'type': 'integer', 'minimum': 1, 'maximum': 1000},
                    'sets': {'type': 'integer', 'minimum': 1, 'maximum': 100},
                }, 'required': ['catalog_index', 'reps', 'sets'],
            }},
            'day': {'type': ['string', 'null'], 'enum': [value for value, _ in PlannedWorkout.DAYS_OF_WEEK] + [None]},
            'time_of_day': {'type': 'string', 'enum': [value for value, _ in PlannedWorkout.TIMES_OF_DAY]},
        }, 'required': ['kind', 'message', 'workouts', 'day', 'time_of_day'],
    }}}


def render_reply(result, catalog):
    """Validate independently of model schema compliance; never render model exercise labels."""
    if result.get('status') == 'incomplete':
        raise ValueError('Incomplete coach reply')
    text = '\n'.join(part.get('text', '') for item in result.get('output', [])
                     if item.get('type') == 'message' for part in item.get('content', [])
                     if part.get('type') == 'output_text').strip()
    reply = json.loads(text)
    kind, workouts = reply.get('kind'), reply.get('workouts')
    if kind not in {'guidance', 'recommendation', 'calendar_plan'} or not isinstance(workouts, list) or len(workouts) > 8:
        raise ValueError('Invalid coach reply')
    if kind == 'guidance':
        if workouts or not isinstance(reply.get('message'), str) or not reply['message'].strip():
            raise ValueError('Invalid guidance')
        return {'gpt_response': reply['message'].strip(), 'exercises': [], 'calendar_action': None}
    if not workouts:
        raise ValueError('No library exercises selected')
    resolved, seen = [], set()
    for workout in workouts:
        index, reps, sets = (workout.get(key) for key in ('catalog_index', 'reps', 'sets'))
        if (type(index) is not int or not 0 <= index < len(catalog)
                or type(reps) is not int or not 1 <= reps <= 1000
                or type(sets) is not int or not 1 <= sets <= 100):
            raise ValueError('Invalid library recommendation')
        exercise_id = catalog[index]['id']
        if exercise_id in seen:
            raise ValueError('Duplicate recommendation')
        seen.add(exercise_id)
        resolved.append((exercise_id, reps, sets))
    # Refresh selected rows so deleted or renamed entries cannot escape snapshot validation.
    current = Exercise.objects.in_bulk(seen)
    if len(current) != len(seen):
        raise ValueError('Library changed while generating reply')
    exercises = [current[exercise_id] for exercise_id, _, _ in resolved]
    lines = [f'- {current[exercise_id].name}: {sets} sets × {reps} reps' for exercise_id, reps, sets in resolved]
    action = None
    if kind == 'calendar_plan':
        day, slot = reply.get('day'), reply.get('time_of_day')
        if day not in dict(PlannedWorkout.DAYS_OF_WEEK) or slot not in dict(PlannedWorkout.TIMES_OF_DAY):
            raise ValueError('Invalid calendar slot')
        action = {'day': day, 'time_of_day': slot, 'workouts': [
            {'exercise': {'id': str(exercise_id), 'name': current[exercise_id].name}, 'reps': reps, 'sets': sets}
            for exercise_id, reps, sets in resolved]}
        heading = f'I prepared this {slot.lower()} workout plan for {day}. Review it, then tap Add to calendar to save it.'
    else:
        heading = 'Here are exercises from the library:'
    # Discard free-form model prose for recommendations, including hallucinated names.
    return {'gpt_response': heading + '\n\n' + '\n'.join(lines),
            'exercises': ExerciseSerializer(exercises, many=True).data, 'calendar_action': action}
