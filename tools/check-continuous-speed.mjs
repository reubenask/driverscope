import assert from 'node:assert/strict';
import {createSpeedProfile} from '../continuous-speed.js';
import {weatherSequence} from '../weather-sequence.js';
import {conditionPatch} from '../environment-weather.js';

const near=(actual,expected,tol=1e-9)=>assert.ok(Math.abs(actual-expected)<tol,
 'Expected '+expected+' within '+tol+', got '+actual);
const clear=createSpeedProfile([]);
const events=weatherSequence({target:'Rain',start:300});
const rain=createSpeedProfile(events);
const fixed=createSpeedProfile(events,false);
const steady=createSpeedProfile([],true,600,conditionPatch('Rain'));
assert.equal(rain(0).distance,0);
for(const t of [0,15,38,76,114,299.999,300,301.1])assert.deepEqual(rain(t),clear(t));
for(const t of [0,300,303,308,315,345,353,600]){
 assert.deepEqual(fixed(t),clear(t));
 near(clear(t).speed-steady(t).speed,10);
 near(clear(t).distance-steady(t).distance,10*t/3.6);
}
assert.equal(rain(304).phase,'Easing off');
assert.ok(rain(304).throttle<clear(304).throttle);
assert.equal(rain(306).phase,'Slowing down');
assert.ok(rain(306).acceleration<-.3);
near(clear(306.3).speed-rain(306.3).speed,5);
assert.equal(rain(311.5).phase,'Holding speed');
near(clear(315).speed-rain(315).speed,10);
assert.equal(rain(350).phase,'Resuming');
assert.ok(rain(350).throttle>clear(350).throttle);
for(const t of [356.5,380,600]){
 assert.equal(rain(t).phase,'Cruising');
 assert.equal(rain(t).speed,clear(t).speed);
 assert.equal(rain(t).response,0);
 near(clear(t).distance-rain(t).distance,45*10/3.6);
}

// Severity varies with exposure. Overlapping mist and wind in a rain
// preset must not add three separate speed reductions.
for(const [target,delta] of [['Rain',10],['Snow',13.12],['Fog',11.56],['Windy',4.9],['Cloudy',0]]){
 const profile=createSpeedProfile(weatherSequence({target,start:0}));
 near(clear(20).speed-profile(20).speed,delta);
 near(clear(60).distance-profile(60).distance,45*delta/3.6);
}
const custom=createSpeedProfile([],true,600,{rain:40});
near(clear(15).speed-custom(15).speed,5);
assert.deepEqual(createSpeedProfile([],false,600,{rain:100})(10),clear(10));
const brief=createSpeedProfile([{name:'Rain',start:34,end:37}]);
assert.ok(brief(41).speed<clear(41).speed&&brief(41).speed>steady(41).speed);
near(clear(50).distance-brief(50).distance,3*10/3.6);

// Inspect derivatives on both sides of each transition and where the old
// 38 s loop previously jumped from a standstill to a moving vehicle.
function derivatives(profile,t){
 const h=.001,before=profile(t-h),sample=profile(t),after=profile(t+h);
 near((after.distance-before.distance)/(2*h),sample.speed/3.6,1e-6);
 near((after.speed-before.speed)/(7.2*h),sample.acceleration,1e-6);
 assert.ok(Math.abs(after.throttle-before.throttle)<.001);
}
for(const t of [34,35.1,37,38,38.1,45.5,48.5])derivatives(brief,t);
for(const t of [300,301.1,311.5,345,346.1,356.5])derivatives(rain,t);
assert.equal(new Set(Array.from({length:16},(_,i)=>clear(i*38).speed.toFixed(3))).size,16);

let count=0;
for(const duration of [60,137,600,1800]){
 const spells=weatherSequence({duration,seed:142});
 const drive=createSpeedProfile(spells,true,duration);
 let previous=drive(0),integral=0;
 const samples=[];
 for(let frame=1;frame<=duration*30;frame++){
  const t=frame/30,s=drive(t);
  assert.ok(s.speed>31&&s.speed<52&&Math.abs(s.acceleration)<.86);
  assert.ok(s.distance>previous.distance&&Math.abs(s.speed-previous.speed)<.105);
  assert.ok(s.throttle>0&&s.throttle<1&&Math.abs(s.throttle-previous.throttle)<.01);
  assert.ok(s.response>=0&&s.response<=1);
  assert.equal(s.brake,0);
  assert.equal(s.pedalTarget,'gas');
  assert.equal(s.transfer+s.lift,0);
  assert.equal(s.feet.right.contacts,1);
  assert.equal(s.feet.brakeCount,0);
  near(s.acceleration,s.throttle*3.2-.75-.00146*(s.speed/3.6)**2);
  integral+=(s.speed+previous.speed)/(2*3.6*30);
  if(frame%30===0)samples.push([t,s]);
  if(t%38===0&&t<duration)derivatives(drive,t);
  previous=s;
  count++;
 }
 near(integral,drive(duration).distance,.0001);
 for(const [t,s] of samples.reverse())assert.deepEqual(drive(t),s);
 assert.deepEqual(drive(duration+10),drive(duration));
}
console.log('Continuous speed passed.',count,'samples, 60–1800 s, reverse seeks, weather response and former 38 s boundaries. Rain from 300 s, km/h at 300, 306, 312, 350, 360:',[300,306,312,350,360].map(t=>rain(t).speed.toFixed(2)).join(', '));
