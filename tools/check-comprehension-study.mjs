import assert from 'node:assert/strict';
import Papa from 'papaparse';
import {authority, modes} from '../interaction-study.js';
import {assessmentOrder, rosterCodes, choices, fields, policy, questions, responsesCSV, scenarios, score} from '../comprehension-study.js';

const keys = [
  ['no', 'driver', 'both', 'monitor'],
  ['yes', 'system', 'pedals', 'monitor'],
  ['no', 'driver', 'wheel', 'monitor'],
  ['yes', 'system', 'neither', 'monitor'],
  ['no', 'driver', 'both', 'hold'],
  ['yes', 'driver', 'both', 'monitor']
];
assert.deepEqual(scenarios.map(s => s.id), ['s01', 's02', 's03', 's04', 's05','s06']);
const frames = scenarios.map((s, i) => {
  const [ability, source, action, response] = keys[i];
  assert.deepEqual(s.truth, {ability, authority: source, action, response});
  const mode = i >= 4 ? 'Manual' : modes[i];
  assert.equal(s.mode,mode);
  assert.doesNotMatch(s.situation,/manual|active|commands|driver controls|system (?:steers|controls)/i);
  const frame = authority(mode, s.time);
  const {steeringActive, pedalsActive} = frame.human;
  const human = i >= 3 && i < 5 ? pedalsActive : steeringActive;
  assert.equal(ability, human && i!==5 ? 'no' : 'yes');
  assert.equal(source, human ? 'driver' : 'system');
  assert.equal(action, steeringActive ? (pedalsActive ? 'both' : 'wheel') : (pedalsActive ? 'pedals' : 'neither'));
  return frame;
});
assert.equal(frames[0].state.zone, 'Road ahead');
assert.ok(frames[0].output.steer > 0);
assert.equal(frames[1].state.zone, 'Left mirror');
assert.ok(frames[1].output.acceleration < 0);
assert.equal(frames[2].state.rightRelease, 1);
assert.equal(frames[2].state.leftRelease, 0);
assert.ok(frames[2].output.brake > 0);
assert.ok(frames[3].output.speed > 0 && frames[3].output.brake > 0);

assert.equal(scenarios[3].task, scenarios[4].task);
assert.equal(frames[4].output.speed, 0);
assert.ok(frames[4].output.brake > 0);
assert.match(scenarios[3].rule, /monitors and may intervene/);
assert.match(scenarios[4].rule, /hold the brake/);
assert.deepEqual(fields, ['ability', 'authority', 'action', 'response']);

// A correct command allocation does not earn a point for driver response.
for (const [index, response] of [[3, 'defer'], [4, 'monitor']]) {
  const s = scenarios[index];
  const mistake = score(s, {...s.truth, response, confidence: 100});
  assert.deepEqual(mistake.fields, {ability: true, authority: true, action: true, response: false});
  assert.equal(mistake.correct, 3);
}

const combinations = fields.reduce((list, field) => list.flatMap(previous =>
  Object.keys(choices[field]).map(value => ({...previous, [field]: value}))), [{}]);
assert.equal(combinations.length * scenarios.length, 1080);
for (const s of scenarios) {
  for (const answers of combinations) {
    const checks = Object.fromEntries(fields.map(field => [field, answers[field]==='unsure' ? null : answers[field] === s.truth[field]]));
    const unsure = Object.values(checks).filter(v=>v===null).length;
    const correct = Object.values(checks).filter(Boolean).length;
    for (const confidence of [0, 37.5, 100]) {
      assert.deepEqual(score(s, {...answers, confidence}), {correct, unsure, incorrect: 4-correct-unsure, accuracy: unsure === 4 ? null : 100 * correct / (4-unsure), fields: checks});
    }
  }
}

const s = scenarios[0];
const answers = {...s.truth, confidence: 0};
for (const field of Object.keys(answers)) {
  const incomplete = {...answers};
  delete incomplete[field];
  assert.throws(() => score(s, incomplete), RangeError);
}
for (const bad of [
  {ability: 'maybe'}, {ability: ['yes']}, {authority: 'toString'}, {action: 'all'}, {response: 'system'},
  ...[-1, 101, '0', null, NaN, Infinity, false].map(confidence => ({confidence}))
]) assert.throws(() => score(s, {...answers, ...bad}), RangeError);
assert.throws(() => score(null, answers), RangeError);
assert.throws(() => score({...s, truth: scenarios[1].truth}, answers), RangeError);
assert.throws(() => score(s), RangeError);

assert.equal(scenarios[5].time,s.time);
assert.equal(scenarios[5].situation,s.situation);
assert.equal(scenarios[5].task,s.task);
assert.equal(scenarios[5].truth.authority,s.truth.authority);
assert.notEqual(scenarios[5].truth.ability,s.truth.ability);
assert.match(scenarios[5].display,/READY/);
assert.deepEqual(rosterCodes(' 001, 01\nP_2   P-4 '),['001','01','P_2','P-4']);
for(const text of ['','01, 01','<script>','=SUM(B7)','+1','-01','@1','012345678901234567890123456789012']){
 assert.throws(()=>rosterCodes(text),RangeError);
}
const rows=Array.from({length:6},(_,i)=>assessmentOrder(i+1).map(s=>s.id));
assert.deepEqual(assessmentOrder(7),assessmentOrder(1));
for(const bad of [0,-1,'1',NaN,Infinity,1.1])assert.throws(()=>assessmentOrder(bad),RangeError);
for(const [i,row] of rows.entries()){
 assert.equal(new Set(row).size,6);
 assert.equal(new Set(rows.map(r=>r[i])).size,6);
}
assert.equal(new Set(rows.flatMap(r=>r.slice(1).map((id,i)=>r[i]+'-'+id))).size,30);
const metadata={participant:'001',session:'S01',condition:'C-A',attempt:'ID1',position:1,number:1,status:'submitted',reason:''};
const firstFor=a=>Object.fromEntries(fields.map((k,i)=>[k,{choice:a[k],ms:i}]));
const training = {...metadata,mode:'training',scenario:s,info:'compact',alerts:false,answers,ms:3,first:firstFor(answers),order:[s.id]};
const other = scenarios[1];
const nextAnswers={...other.truth,action:'both',confidence:83};
const assessment = {
  ...metadata,attempt:'ID2',mode:'assessment',scenario:other,info:'detailed',alerts:true,
  answers:nextAnswers,ms:1250.5,first:firstFor(nextAnswers),order:rows[1],position:2
};
const csv = responsesCSV([training,assessment]);
assert.equal(responsesCSV([training,assessment]),csv);
assert.equal(responsesCSV([]),csv.split('\r\n')[0]+'\r\n');
const parse=csv=>{
 const table=Papa.parse(csv,{header:true,skipEmptyLines:true});
 assert.deepEqual(table.errors,[]);
 return table.data;
};
const [first,second]=parse(csv);
assert.deepEqual([first.correct,first.incorrect,first.unsure,first.accuracy_pct,first.confidence_pct,first.first_answer_ms],['4','0','0','100','0','0']);
assert.deepEqual([second.correct,second.incorrect,second.unsure,second.accuracy_pct,second.confidence_pct,second.response_ms],['3','1','0','75','83','1250.5']);
assert.equal(first.participant_code,'001');
assert.equal(second.exercise_policy,policy);
assert.equal(first.authority_prompt,questions.authority);
assert.equal(first.action_prompt,questions.action);
assert.equal(first.response_prompt,questions.response);
assert.equal(second.session_code,'S01');
assert.equal(second.condition_code,'C-A');
assert.equal(second.attempt_id,'ID2');
assert.equal(second.trial_id,'ID2-1');
assert.equal(second.planned_order,rows[1].join(' '));
assert.equal(second.submit_ms,second.response_ms);
assert.equal(second.response_label,choices.response.monitor);
const custom = {...s, display: 'First, "second"\nthird'};
assert.equal(parse(responsesCSV([{...training,scenario:custom}]))[0].display,custom.display);
for (const info of ['compact','detailed']) {
  for (const alerts of [true,false]) {
    const [r]=parse(responsesCSV([{...training,info,alerts}]));
    assert.equal(r.detail,info==='detailed'?s.detail:'');
    assert.equal(r.alert,alerts?s.alert:'');
  }
}
const [unsure]=parse(responsesCSV([{...training,answers:{...answers,authority:'unsure'}}]));
assert.equal(unsure.authority_correct,'');
assert.equal(unsure.authority_answer,'unsure');
assert.equal(unsure.authority_first_answer,'driver');
assert.equal(unsure.unsure,'1');
assert.equal(unsure.incorrect,'0');
const partial={...assessment,status:'interrupted',reason:'hidden',answers:{ability:'no'},first:{ability:{choice:'no',ms:200}}};
const [interrupted]=parse(responsesCSV([partial]));
assert.equal(interrupted.trial_status,'interrupted');
assert.equal(interrupted.stop_reason,'hidden');
assert.equal(interrupted.first_answer_ms,'200');
assert.equal(interrupted.interrupted_ms,'1250.5');
for(const k of ['response_ms','submit_ms','confidence_pct','correct','unsure','incorrect','ability_correct','authority_answer','authority_first_ms']){
 assert.equal(interrupted[k],'',k);
}
for (const bad of [{mode:'other'},{info:'full'},{alerts:1},{ms:-1},{ms:NaN},{answers:{}},{condition:'=D3'},{session:''},{participant:'$'},{position:0},{attempt:'@BAD'}]) {
  assert.throws(() => responsesCSV([{...training,...bad}]),RangeError);
}
console.log('Comprehension passed 6 scenes, 1080 answer combinations × 3 confidence values, uncertainty, Williams order, codes, interrupted timing and CSV.');
