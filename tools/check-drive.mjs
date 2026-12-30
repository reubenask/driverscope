import assert from 'node:assert/strict'
import {items,styles,fresh,plan,moment,switches,outcome,around,length,hold,distanceAt} from '../ar-drive.js'
const ids=Object.keys(items);let n=0
// Every setting of the three switches, for each item alone and inside the full drive.
for(const id of ids)for(const focus of [null,id])for(const rest of ['gone','unshown'])for(let bits=0;bits<8;bits++){
 const s=fresh();s.focus=focus;s.rest=rest;Object.assign(s.items[id],{road:!!(bits&1),car:!!(bits&2),driver:!!(bits&4)});const steps=plan(s)
 for(let t=0;t<=length;t+=.5){const m=moment(t,s,steps);n++
  for(const o of m.told)assert(o.car,'told about something the car did not notice')
  if(m.main){assert(m.told.includes(m.main));assert(m.main.words.split(' ').length<=4)}
  if(m.main)assert(!m.told.some(o=>o.level>m.main.level),'a more urgent item lost')
  if(focus)assert(m.told.every(o=>o.id===focus),'another item leaked into a single test')
  if(focus&&rest==='gone')assert(m.list.every(o=>o.id===focus))}
}
const s=fresh(),steps=plan(s);let run=0
for(let i=1;i<steps.length;i++){run++;if(steps[i]!==steps[i-1]){const t=i/10,a=around(t,s),old=a.find(o=>o.id===steps[i-1]),now=a.find(o=>o.id===steps[i]);if(old?.level>1&&now&&now.level===old.level)assert(run/10>=hold-1e-9,'message flickers at '+t);run=0}}
for(const id of ids)assert(steps.includes(id),id+' never gets the main message')
const most=Math.max(...steps.map((_,i)=>around(i/10,s).length));assert(most>=2)
s.items.limit.car=false;assert.equal(moment(30,s).limit,50);assert.equal(moment(30,fresh()).limit,30)
for(const id of ids)for(const rest of ['gone','unshown'])assert.equal(moment(30,{...fresh(),focus:id,rest}).limit,30,'wrong limit when testing '+id)
for(let t=0;t<length;t+=.1)assert(distanceAt(t+.1)>=distanceAt(t))
console.log(n+' moments pass. Most items at once: '+most)
console.log(steps.reduce((a,x,i)=>{if(!a.length||a.at(-1)[1]!==x)a.push([i/10,x]);return a},[]).map(x=>x.join(' ')).join(' | '))
