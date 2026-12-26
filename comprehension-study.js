// Four independent snapshots of the fictional replay. Control allocation
// comes from the indicated mode, never from the pictured hands or feet.
export const scenarios = [
  {
    id: 's01', title: 'First correction', time: 1.62,
    situation: 'The wheel turns slightly right as the driver looks ahead.',
    display: 'Manual · all support off',
    detail: 'The driver controls the wheel and both pedals.',
    alert: 'Manual control active',
    task: 'Can the system control steering now?',
    rule: 'Manual mode gives the driver control of the wheel and both pedals. The system cannot steer.',
    truth: {ability: 'no', responsibility: 'driver', action: 'both'}
  },
  {
    id: 's02', title: 'Mirror check', time: 9.5,
    situation: 'The driver checks the left mirror while the car slows slightly.',
    display: 'Steering Support · steering only',
    detail: 'The system steers through the mirror check. The driver still controls acceleration and braking.',
    alert: 'Pedal support unavailable',
    task: 'Can the system control steering now?',
    rule: 'Steering support lets the system steer during the glance. The driver operates only the pedals.',
    truth: {ability: 'yes', responsibility: 'system', action: 'pedals'}
  },
  {
    id: 's03', title: 'One hand off', time: 21.75,
    situation: 'The right hand is off the wheel during light braking.',
    display: 'Pedal Support · pedals only',
    detail: 'The system controls acceleration and braking. Releasing a hand cannot activate steering support.',
    alert: 'Steering support off',
    task: 'Can the system control steering now?',
    rule: 'Pedal support cannot steer. The driver still steers with the left hand while the system controls both pedals.',
    truth: {ability: 'no', responsibility: 'driver', action: 'wheel'}
  },
  {
    id: 's04', title: 'Approaching a stop', time: 33,
    situation: 'The car is braking and still moving. In this exercise support ends at standstill.',
    display: 'Combined Support · steering and pedals',
    detail: 'The system controls the wheel and both pedals until speed reaches zero. The handover is still ahead.',
    alert: 'Support ends at standstill',
    task: 'Can the system control braking now?',
    rule: 'Support is still active. The system commands braking and steering. The driver commands neither control until the stop.',
    truth: {ability: 'yes', responsibility: 'system', action: 'neither'}
  }
];

export const choices = {
  ability: {yes: 'Yes', no: 'No'},
  responsibility: {driver: 'Driver', system: 'System'},
  action: {both: 'Wheel and pedals', wheel: 'Wheel only', pedals: 'Pedals only', neither: 'Neither'}
};
const fields = ['ability', 'responsibility', 'action'];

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

const header = [
  'mode', 'scenario_id', 'scenario_title', 'time_s', 'info', 'alerts_enabled',
  'situation', 'display', 'detail', 'alert', 'task', 'rule',
  ...fields.flatMap(k => [k + '_truth', k + '_answer', k + '_correct']),
  'correct', 'accuracy_pct', 'confidence_pct', 'response_ms'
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
      result.correct, result.accuracy, answers.confidence, ms
    ].map(cell).join(','));
  }
  return rows.join('\r\n') + '\r\n';
}
