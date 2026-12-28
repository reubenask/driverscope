import {duration, pedalsAt, sample} from './motion.js';

export const modes = Object.freeze(['Manual', 'Steering Support', 'Pedal Support', 'Combined Support']);
const hz = 10;
const dt = .001;

function commands(steeringActive, pedalsActive, output) {
  return {
    steeringActive, pedalsActive,
    steer: steeringActive ? output.steer : 0,
    throttle: pedalsActive ? output.throttle : 0,
    brake: pedalsActive ? output.brake : 0
  };
}

// The matched reference and command channels are shared by several labs.
// Only the Interaction viewer maps authority to an illustrative driver pose.
export function authority(mode, t) {
  if (!Number.isFinite(t) || t < 0 || t > duration) throw new RangeError('Time outside the script');
  const state = sample(t);
  // Signed 1 ms forward difference of speed, holding the stopped endpoint.
  const next = pedalsAt(Math.min(t + dt, duration));
  return allocate(mode,state,(next.speed-state.speed)/(3.6*dt));
}

export function systemControls(mode){
  if (!modes.includes(mode)) throw new RangeError('Unknown interaction mode');
  return {
    steeringActive: mode === 'Steering Support' || mode === 'Combined Support',
    pedalsActive: mode === 'Pedal Support' || mode === 'Combined Support'
  };
}
export function allocate(mode,state,acceleration=state.acceleration){
  const {steeringActive:steering,pedalsActive:pedals}=systemControls(mode);
  const output = {
    steer: state.steer * 180 / Math.PI,
    throttle: state.throttle * 100,
    brake: state.brake * 100,
    speed: state.speed,
    acceleration
  };
  return {
    state,
    human: commands(!steering, !pedals, output),
    machine: commands(steering, pedals, output),
    output
  };
}

const axes = ['steer_deg_right_positive', 'throttle_pct', 'brake_pct'];
const ownerColumns = owner => ['steering_active', 'pedals_active', ...axes].map(name => owner + '_' + name);
const header = [
  'time_s', 'mode', 'source', ...ownerColumns('human'), ...ownerColumns('machine'),
  ...axes.map(name => 'output_' + name), 'output_speed_kmh', 'output_acceleration_m_s2'
];
const values = c => [c.steer, c.throttle, c.brake];
const ownerValues = c => [c.steeringActive, c.pedalsActive, ...values(c)];

// The reference covers [0,38). A run additionally preserves off-grid
// switches and its last reviewed instant, without duplicating grid points.
export function authorityCSV(mode,run=null) {
  const rows = [[...header,...run?['event']:[]].join(',')];
  const stamp=t=>Math.round(t*1e9)/1e9;
  const stop=run?stamp(run.end):duration;
  const changes=run?.changes.map(c=>({...c,t:stamp(c.t)}));
  const times=new Set();
  for(let i=0;i<stop*hz;i++)times.add(i/hz);
  if(run){
    times.add(stop);
    for(const c of changes)times.add(c.t);
  }
  for(const t of [...times].sort((a,b)=>a-b)){
    if(run)mode=changes.findLast(c=>c.t<=t).mode;
    const {human, machine, output} = authority(mode, t);
    rows.push([
      run?t:t.toFixed(1), mode, 'simulation', ...ownerValues(human), ...ownerValues(machine),
      ...values(output), output.speed, output.acceleration,
      ...run?[changes.filter(c=>c.t===t).map(c=>c.mode).join(' | ')]:[]
    ].join(','));
  }
  return rows.join('\r\n') + '\r\n';
}
