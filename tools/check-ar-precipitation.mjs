import assert from 'node:assert/strict'
import {Scene} from 'three'
import {effectiveFog,precipitation} from '../ar-street.js'
import {conditionPatch,conditions} from '../environment-weather.js'

// Inspect actual line coordinates at one instant, independent of WebGL.
function field(mixed){
 const scene=new Scene(),update=precipitation(scene,undefined,mixed)
 const [lines]=scene.children
 return (rain,snow)=>{
  update({t:7.25,speed:10},{rain,snow,wind:34})
  if(!lines.visible)return new Float32Array()
  const {attributes,drawRange}=lines.geometry
  return attributes.position.array.slice(0,drawRange.count*3)
 }
}

const drive=field(true),home=field(false)
const drops=home(80,0),flakes=home(0,82)
assert.equal(drive(0,0).length,0)
assert.equal(drops.length,1120*6)
assert.equal(flakes.length,1148*6)
assert.deepEqual(home(80,50),drops)
assert.deepEqual(home(50,82),flakes)
assert.ok(Math.abs(drops[1]-drops[4]-.23)<1e-5)
assert.ok(Math.abs(flakes[1]-flakes[4]-.064)<1e-5)

// Cross the old switch point in both directions. Surviving particles keep
// exactly their original positions, including after a seek or replay.
for(const [rain,snow] of [[80,0],[41,40],[40,40],[40,41],[0,82],[40,41],[41,40],[80,0]]){
 const frame=drive(rain,snow),split=rain*14*6
 assert.equal(frame.length,split+snow*14*6)
 assert.deepEqual(frame.subarray(0,split),drops.subarray(0,split))
 assert.deepEqual(frame.subarray(split),flakes.subarray(0,snow*14*6))
}
assert.equal(drive(100,100).length,2*1400*6)
assert.equal(drive(0,0).length,0)

assert.equal(effectiveFog(conditionPatch('Rain')),32)
assert.equal(effectiveFog(conditionPatch('Fog')),78)
for(const start of conditions)for(const end of conditions){
 const a=conditionPatch(start),b=conditionPatch(end)
 for(let i=0;i<=100;i++){
  const mix=(x,y)=>x+(y-x)*i/100
  const fog=mix(effectiveFog(a),effectiveFog(b))
  const rendered=effectiveFog({fog,rain:mix(a.rain,b.rain),snow:mix(a.snow,b.snow)})
  assert.ok(Math.abs(rendered-fog)<1e-9)
 }
}
console.log('PASS · Mixed rain and snow, deterministic transitions, dry reset, home rendering and 36 fog blends')
