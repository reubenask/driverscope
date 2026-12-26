// This policy belongs only to the exercise. A hand on the wheel or a foot
// on a pedal is never evidence of the active command source.
export const policy = 'The driver monitors every mode and may intervene. Combined Support ends at zero speed. The driver then takes over and holds the brake.';
export const scenarios = [
  {
    id: 's01', title: 'First correction', time: 1.62,
    situation: 'The wheel turns slightly right as the driver looks ahead.',
    display: 'Manual · all support off',
    detail: 'The driver controls the wheel and both pedals.',
    alert: 'Manual control active',
    task: 'Can the system control steering now?',
    rule: 'The driver commands both controls and continues to monitor the drive.',
    truth: {ability: 'no', authority: 'driver', action: 'both', response: 'monitor'}
  },
  {
    id: 's02', title: 'Mirror check', time: 9.5,
    situation: 'The driver checks the left mirror while the car slows slightly.',
    display: 'Steering Support · steering only',
    detail: 'The system steers through the mirror check. The driver still controls acceleration and braking.',
    alert: 'Pedal support unavailable',
    task: 'Can the system control steering now?',
    rule: 'The system steers. The driver commands the pedals and monitors the steering to intervene if needed.',
    truth: {ability: 'yes', authority: 'system', action: 'pedals', response: 'monitor'}
  },
  {
    id: 's03', title: 'One hand off', time: 21.75,
    situation: 'The right hand is off the wheel during light braking.',
    display: 'Pedal Support · pedals only',
    detail: 'The system controls acceleration and braking. Releasing a hand cannot activate steering support.',
    alert: 'Steering support off',
    task: 'Can the system control steering now?',
    rule: 'The driver steers with the left hand and monitors the system’s pedal commands to intervene if needed.',
    truth: {ability: 'no', authority: 'driver', action: 'wheel', response: 'monitor'}
  },
  {
    id: 's04', title: 'Before standstill', time: 33,
    situation: 'The car is braking and still moving. Support ends at zero speed in this exercise.',
    display: 'Combined Support · steering and pedals',
    detail: 'The system controls steering and braking. The driver monitors until the handover and may intervene.',
    alert: 'Support ends at standstill',
    task: 'Can the system control braking now?',
    rule: 'The system commands steering and braking. The driver directly commands neither control, still monitors and may intervene. The handover comes at zero speed.',
    truth: {ability: 'yes', authority: 'system', action: 'neither', response: 'monitor'}
  },
  {
    id: 's05', title: 'At standstill', time: 35.7,
    situation: 'The same car has reached zero speed. The exercise requires it to remain stopped.',
    display: 'Manual · Combined Support ended',
    detail: 'The driver has both controls again and must hold the brake to keep the car stopped.',
    alert: 'Take over and hold the brake',
    task: 'Can the system control braking now?',
    rule: 'Support ended at zero speed. The driver must resume control of steering and pedals, hold the brake and continue monitoring. Watching alone is insufficient.',
    truth: {ability: 'no', authority: 'driver', action: 'both', response: 'hold'}
  }
];

export const choices = {
  ability: {yes: 'Yes', no: 'No'},
  authority: {driver: 'Driver', system: 'System'},
  action: {both: 'Wheel and pedals', wheel: 'Wheel only', pedals: 'Pedals only', neither: 'Neither control'},
  response: {
    monitor: 'Monitor and intervene if needed',
    hold: 'Take over now and hold the brake',
    defer: 'Leave monitoring to the system'
  }
};
export const fields = Object.keys(choices);
export const questions = {
  authority: 'Who commands that function now?',
  action: 'Which controls does the driver command directly?',
  response: 'What must the driver do now in this exercise?'
};

export function score(scenario, answers) {
  const key = scenarios.find(s => s.id === scenario?.id);
  if (!key || !scenario.truth) throw new RangeError('Unknown scenario');
  if (!Number.isFinite(answers?.confidence) || answers.confidence < 0 || answers.confidence > 100) {
    throw new RangeError('Confidence must be between 0 and 100');
  }
  const result = {};
  for (const field of fields) {
    if (key.truth[field] !== scenario.truth[field]) throw new RangeError('Mismatched answer key');
    const value = answers[field];
    if (typeof value !== 'string' || !Object.hasOwn(choices[field], value)) {
      throw new RangeError('Choose an answer for ' + field);
    }
    result[field] = value === key.truth[field];
  }
  const correct = Object.values(result).filter(Boolean).length;
  return {correct, accuracy: 100 * correct / fields.length, fields: result};
}

// The first revision named command ownership "responsibility". Explicit
// authority and response columns keep the two concepts distinct on export.
const header = [
  'mode', 'scenario_id', 'scenario_title', 'time_s', 'info', 'alerts_enabled',
  'situation', 'display', 'detail', 'alert', 'task', 'rule',
  ...fields.flatMap(k => [k + '_truth', k + '_answer', k + '_correct']),
  'correct', 'accuracy_pct', 'confidence_pct', 'response_ms',
  'exercise_policy', 'authority_prompt', 'action_prompt', 'response_prompt', 'response_label'
];
function cell(value) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function responsesCSV(records) {
  const rows = [header.join(',')];
  for (const {mode, scenario: s, info, alerts, answers, ms} of records) {
    if (!['training', 'assessment'].includes(mode) || !['compact', 'detailed'].includes(info)
        || typeof alerts !== 'boolean' || !Number.isFinite(ms) || ms < 0) {
      throw new RangeError('Invalid trial settings or response time');
    }
    const result = score(s, answers);
    rows.push([
      mode, s.id, s.title, s.time, info, alerts,
      s.situation, s.display, info === 'detailed' ? s.detail ?? '' : '', alerts ? s.alert ?? '' : '',
      s.task, s.rule, ...fields.flatMap(k => [s.truth[k], answers[k], result.fields[k]]),
      result.correct, result.accuracy, answers.confidence, ms,
      policy, questions.authority, questions.action, questions.response, choices.response[answers.response]
    ].map(cell).join(','));
  }
  return rows.join('\r\n') + '\r\n';
}
