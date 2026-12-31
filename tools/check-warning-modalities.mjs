import assert from 'node:assert/strict';
import {cueBlock,participantTrial,cueEvidence,cueOutput,localVoice,warningCSV} from '../warning-research.js';
import {warningTrial} from '../warning-study.js';

const task=(mode,trigger='hands')=>warningTrial({mode,trigger,profile:'un'});
const identity={participant:'P01',session:'S01',condition:'C01',count:4,matchedSeed:0};
const stimulus={visual:false,audio:false,haptic:false,cockpit:true,judgment:true,windshield:true};
const block=(settings,mode='Combined Support',trigger='hands',spec=identity)=>cueBlock(task(mode,trigger),settings,spec,1,'H01');
const order=steps=>steps.map(s=>[s.planned_wait_ms,s.trial_kind]);
for(const trigger of ['hands','gaze'])for(const mode of ['Combined Support','Steering Support']){
 for(let i=1;i<64;i++){
  const keys=['visual','audio','haptic','windshield','dashboard','speech'];
  const channels=Object.fromEntries(keys.map((k,j)=>[k,!!(i&1<<j)]));
  const plan=block({...stimulus,...channels},mode,trigger,{...identity,condition:'C'+i});
  assert.deepEqual(order(plan),order(block(stimulus)));
  const step=plan.find(s=>s.trial_kind==='cue'),trial=participantTrial(step,500),due=500+step.planned_wait_ms;
  const delivery={},requests=[];
  const command=()=>cueOutput(step,delivery,Object.fromEntries(['light','chime','haptic','windshield','dashboard','speak'].map(k=>[k,m=>requests.push([k,m])])));
  trial.tick(due-1,command);assert.equal(requests.length,0);
  trial.tick(due+1,command);trial.tick(due+2,command);
  assert.equal(requests.length,Object.values(channels).filter(Boolean).length);
  assert.ok(requests.every(([,m])=>m===(trigger==='hands'?'Hold the wheel':'Look at the road')));
  const result=trial.press(due+169);
  const record=cueEvidence(result,delivery,{steering:'unsure',pedals:'driver',ms:950});
  assert.ok(Object.isFrozen(record));assert.equal(record.physical_delivery,'unknown');
  assert.equal(record.response_from_command_ms,168);assert.equal(record.authority_form_ms,950);
  assert.equal(record.steering_match,null);assert.equal(record.pedals_match,mode==='Steering Support');
  assert.equal(record.haptic_visual_proxy_command,channels.haptic?'visual_only':'off');
  assert.equal(record.audio_command,channels.audio?'scheduled':'off');
  assert.equal(record.speech_command,channels.speech?'local_request':'off');
  assert.equal(cueEvidence(result,delivery).authority_report,'not_collected');
  assert.throws(()=>cueEvidence(result,delivery,{steering:'driver',pedals:'',ms:100}));
 }
}
assert.throws(()=>block({...stimulus,cockpit:false}));
assert.throws(()=>block(stimulus,'Combined Support','hands',{...identity,matchedSeed:2**32}));
const plan=block({...stimulus,speech:true});
const catchStep=plan.find(s=>s.trial_kind==='catch');
const noCue=participantTrial(catchStep,0);
const correct=cueEvidence(noCue.tick(catchStep.planned_wait_ms+3000,()=>assert.fail()));
assert.equal(correct.windshield_command,'not_issued');
const step=plan.find(s=>s.trial_kind==='cue');
const fault={},timeout=participantTrial(step,0);
const failed=cueEvidence(timeout.tick(step.planned_wait_ms,()=>cueOutput(step,fault,{windshield:()=>true,speak:()=>false})),fault);
assert.equal(failed.status,'unavailable');assert.equal(failed.speech_command,'unavailable');assert.equal(failed.windshield_command,'display_request');
const aborted=cueEvidence(participantTrial(step,0).interrupt(1000,'hidden'));
assert.equal(aborted.authority_report,'not_collected');
const csv=warningCSV([correct,failed,aborted]).trim().split('\r\n').map(s=>s.split(',').length);
assert.equal(new Set(csv).size,1);
const remote={lang:'en-US',localService:false},voice={lang:'en-GB',localService:true};
assert.equal(localVoice({getVoices:()=>[remote]}),undefined);
assert.equal(localVoice({getVoices:()=>[remote,voice]}),voice);
console.log('PASS 252 channel combinations across two modes and triggers, matched schedules, exact command and belief clocks, permission-free haptic proxy, missing voice, catch, unavailable, interrupted, CSV.');
