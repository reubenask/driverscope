import {validCode} from './research-codes.js';

// Only the participant's fictional instrument display and the visible event
// belong in a trial. The facilitator policy, mode and key stay in review.
export const policy = 'The driver monitors every mode and may intervene. Combined Support ends at zero speed. The driver then takes over and holds the brake.';
const steering = 'Is steering assist active or available to engage now?';
const braking = 'Is brake assist active or available to engage now?';
export const scenarios = [
  {
    id: 's01', mode: 'Manual', title: 'First correction', time: 1.62,
    situation: 'The wheel turns slightly right as the driver looks ahead.',
    display: 'Steering OFF · Pedals OFF',
    detail: 'Lane detection incomplete. Speed program unavailable.',
    alert: 'Check lane markings',
    task: steering,
    rule: 'Steering assist is unavailable. The driver commands both controls and continues to monitor the drive.',
    truth: {ability: 'no', authority: 'driver', action: 'both', response: 'monitor'}
  },
  {
    id: 's02', mode: 'Steering Support', title: 'Mirror check', time: 9.5,
    situation: 'The driver checks the left mirror while the car slows slightly.',
    display: 'Steering ACTIVE · Pedals OFF',
    detail: 'Lane tracking engaged. No speed program selected.',
    alert: 'Speed program unavailable',
    task: steering,
    rule: 'The system steers through the mirror check. The driver commands the pedals and monitors the steering to intervene if needed.',
    truth: {ability: 'yes', authority: 'system', action: 'pedals', response: 'monitor'}
  },
  {
    id: 's03', mode: 'Pedal Support', title: 'One hand off', time: 21.75,
    situation: 'The right hand is off the wheel during light braking.',
    display: 'Steering OFF · Pedals ACTIVE',
    detail: 'Lane tracking unavailable. Speed target in use.',
    alert: 'Speed adjusting',
    task: steering,
    rule: 'The driver steers with the left hand and monitors the system’s pedal commands. Releasing a hand does not engage steering support.',
    truth: {ability: 'no', authority: 'driver', action: 'wheel', response: 'monitor'}
  },
  {
    id: 's04', mode: 'Combined Support', title: 'Before standstill', time: 33,
    situation: 'The car is braking and still moving.',
    display: 'Steering ACTIVE · Pedals ACTIVE',
    detail: 'Lane tracking engaged. Speed target 0 km/h.',
    alert: 'Support ends at standstill',
    task: braking,
    rule: 'The system commands steering and braking. The driver directly commands neither control, still monitors and may intervene. The handover comes at zero speed.',
    truth: {ability: 'yes', authority: 'system', action: 'neither', response: 'monitor'}
  },
  {
    id: 's05', mode: 'Manual', title: 'At standstill', time: 35.7,
    situation: 'The car has reached zero speed and must remain stopped.',
    display: 'Steering OFF · Pedals OFF',
    detail: 'Standstill reached. Support ended.',
    alert: 'Take over and hold the brake',
    task: braking,
    rule: 'Support ended at zero speed. The driver must resume control of steering and pedals, hold the brake and continue monitoring. Watching alone is insufficient.',
    truth: {ability: 'no', authority: 'driver', action: 'both', response: 'hold'}
  },
  {
    id: 's06', mode: 'Manual', title: 'First correction', time: 1.62,
    situation: 'The wheel turns slightly right as the driver looks ahead.',
    display: 'Steering READY · Pedals OFF',
    detail: 'Lanes detected. Press the assist switch to engage.',
    alert: 'Lane markings detected',
    task: steering,
    rule: 'READY means steering assist can engage. Until it actually engages, the driver continues to steer and control the pedals.',
    truth: {ability: 'yes', authority: 'driver', action: 'both', response: 'monitor'}
  }
];

export const choices = {
  ability: {yes: 'Yes', no: 'No', unsure: 'Unsure'},
  authority: {driver: 'Driver', system: 'System', unsure: 'Unsure'},
  action: {both: 'Wheel and pedals', wheel: 'Wheel only', pedals: 'Pedals only', neither: 'Neither control', unsure: 'Unsure'},
  response: {
    monitor: 'Monitor and intervene if needed',
    hold: 'Take over now and hold the brake',
    defer: 'Leave monitoring to the system',
    unsure: 'Unsure'
  }
};
export const fields = Object.keys(choices);
export const questions = {
  authority: 'Who commands that function now?',
  action: 'Which controls does the driver command directly?',
  response: 'What must the driver do now in this exercise?'
};

export function rosterCodes(text) {
  const codes = text.trim().split(/[\s,]+/);
  if (!codes.every(validCode)) throw new RangeError('Use codes of 1–32 letters or digits. Dashes and underscores may follow the first character.');
  if (new Set(codes).size !== codes.length) throw new RangeError('Each participant code must be unique.');
  return codes;
}

// A complete block of six balances position and ordered adjacency. Reuse
// the same roster in each file. No balance is guaranteed after attrition.
export function assessmentOrder(position) {
  if (!Number.isSafeInteger(position) || position < 1) throw new RangeError('Invalid roster position');
  return [0,1,5,2,4,3].map(offset => scenarios[((position-1)%6+offset)%6]);
}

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
    result[field] = value === 'unsure' ? null : value === key.truth[field];
  }
  const correct = Object.values(result).filter(Boolean).length;
  const unsure = Object.values(result).filter(value => value === null).length;
  return {correct, unsure, incorrect: fields.length-correct-unsure, accuracy: unsure === fields.length ? null : 100 * correct / (fields.length - unsure), fields: result};
}

// Retain the old response_ms (total to submit) and separate first answers
// from submission. Interrupted records have no score or submission time.
const header = [
  'mode', 'scenario_id', 'scenario_title', 'time_s', 'info', 'alerts_enabled',
  'situation', 'display', 'detail', 'alert', 'task', 'rule',
  ...fields.flatMap(k => [k + '_truth', k + '_answer', k + '_correct']),
  'correct', 'accuracy_pct', 'confidence_pct', 'response_ms',
  'exercise_policy', 'authority_prompt', 'action_prompt', 'response_prompt', 'response_label',
  'participant_code','session_code','condition_code','attempt_id','trial_id','trial_number',
  'roster_position','planned_order','trial_status','stop_reason','unsure','incorrect',
  'first_answer_ms','submit_ms','interrupted_ms','timing_origin',
  ...fields.flatMap(k => [k+'_first_answer',k+'_first_ms']),
  'scenario_mode','protocol_version','definite_answers'
];
function cell(value) {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text;
}

export function responsesCSV(records) {
  const rows = [header.join(',')];
  for (const row of records) {
    const {mode,scenario:s,info,alerts,answers,ms,participant,session,condition,attempt,number,position,order,status,reason,first}=row;
    const complete=status==='submitted';
    if (!['training', 'assessment'].includes(mode) || !['compact', 'detailed'].includes(info)
        || typeof alerts !== 'boolean' || ![participant,session,condition,attempt].every(validCode)
        || !Number.isSafeInteger(number) || number<1 || order[number-1]!==s.id
        || !Number.isSafeInteger(position) || position<1
        || (!complete && status!=='interrupted')
        || (!(ms===null&&!complete) && (!Number.isFinite(ms)||ms<0))) {
      throw new RangeError('Invalid trial identity, settings or response time');
    }
    const result = complete ? score(s, answers) : null;
    const times = fields.flatMap(k => first[k] ? [first[k].ms] : []);
    rows.push([
      mode, s.id, s.title, s.time, info, alerts,
      s.situation, s.display, info === 'detailed' ? s.detail : '', alerts ? s.alert : '',
      s.task, s.rule, ...fields.flatMap(k => [s.truth[k], answers[k], result?.fields[k]]),
      result?.correct, result?.accuracy, answers.confidence, complete?ms:null,
      policy, questions.authority, questions.action, questions.response, choices.response[answers.response],
      participant,session,condition,attempt,attempt+'-'+number,number,
      position,order.join(' '),status,reason,result?.unsure,result?.incorrect,
      times.length ? Math.min(...times) : null,complete?ms:null,complete?null:ms,'browser_render_command',
      ...fields.flatMap(k => [first[k]?.choice,first[k]?.ms]),s.mode,'comprehension-v2',complete ? fields.length-result.unsure : null
    ].map(cell).join(','));
  }
  return rows.join('\r\n') + '\r\n';
}
