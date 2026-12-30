import assert from 'node:assert/strict'
import JSZip from 'jszip'
import {axes,displays,library,storyById,resolveStory,defaultRules,predict,rankStories,frameAt} from '../belief-engine.js'
import {accuracy,beginAttempt,beliefRows,screeningRows,validateBelief} from '../wet-belief.js'
import {validCode} from '../research-codes.js'
import {freeze,evidenceChanges} from '../wet-freeze.js'
import {blankStudy} from '../wet-example.js'
import {writeExcel,writeJSON,readTables} from '../wet-io.js'
import {csv,report} from '../wet-report.js'
import {makePack} from '../wet-pack.js'

const rules=defaultRules()
const view=(id,r=rules)=>predict(storyById(id),r)
assert.equal(library.length,72)
assert.equal(new Set(library.map(s=>s.id)).size,72)
for(const axis of Object.keys(axes)){
 for(const display of Object.keys(displays)){
  assert.equal(rankStories(rules,'hunter',axis,display).length,12)
  const hit=view(axis+'-'+display+'-clear'),miss=view(axis+'-'+display+'-blocked')
  assert.equal(hit.active,1);assert.equal(miss.active,0)
  assert.equal(frameAt(hit.frames,1.999).active,0)
  assert.equal(frameAt(hit.frames,2).active,1)
  if(display!=='status'){
   const visible=s=>s.frames.map(({screen,action,obscured})=>({screen,action,obscured}))
   assert.deepEqual(visible(hit),visible(miss))
   assert.deepEqual(hit.beliefs,[1,0])
   assert.deepEqual(miss.beliefs,[1,0])
   assert.deepEqual(hit.errors,[0,1]);assert.deepEqual(miss.errors,[1,0])
  }
 }
}
for(const s of library){
 const x=predict(s,rules)
 if(s.display==='status')assert.equal(x.gap+x.risk,0)
 if(s.events[1]==='request'&&s.events[0]==='request')assert.match(resolveStory(s)[2].action,/again/)
}
const repeated=view('steer-silent-repeat')
assert.equal(repeated.frames[0].obscured,true)
assert.match(repeated.frames[0].action,/missing/)
assert.deepEqual(repeated.errors,[1,0])
const hunter=rankStories(rules,'hunter'),duel=rankStories(rules,'duel')
assert.deepEqual([hunter[0].risk,hunter[0].gap],[1,0])
assert.equal(duel[0].gap,1)
assert.ok(duel.every((s,i)=>!i||duel[i-1].gap>=s.gap))
assert.ok(hunter.every((s,i)=>!i||hunter[i-1].risk>=s.risk))
const alternative=defaultRules()
alternative[0].silent=50;alternative[0].loss=25;alternative[1].silent=20
assert.deepEqual(view('steer-silent-repeat',alternative).beliefs.map(n=>Math.round(n*100)),[75,36])
assert.equal(view('speed-silent-return',alternative).beliefs[0],.75)
assert.equal(view('speed-silent-cancel',alternative).beliefs[0],.25)
assert.equal(view('speed-silent-resume',alternative).beliefs[0],.875)
assert.equal(rankStories([rules[0],rules[0]],'duel')[0].gap,0)
assert.throws(()=>rankStories([{...rules[0],silent:101},rules[1]],'duel'))
console.log('PASS 72 fictional cases, display-matched pairs, two axes, repeated commands, feedback controls, ties and independent scores')
const sample=blankStudy()
const codes={participant:'001',session:'S1',condition:'T_2'}
for(const bad of ['','_Person','x,2','1\n','=1+2','+233','0'.repeat(33),null])assert.equal(validCode(bad),false)
const id=duel[0].id
const data=sample.belief={version:1,rules,planned:[id],selected:id,attempts:[]}
const a=beginAttempt(codes,id,rules)
Object.assign(a,{exposures:[0,2010],probeMs:4011,first:'driver',firstMs:410,answer:'unsure',confidence:0,submitMs:2199,status:'complete',reason:null})
data.attempts.push(a)
validateBelief(data)
assert.equal(accuracy(a),null)
assert.equal(accuracy({...a,answer:'system'}),false)
assert.equal(accuracy({...a,answer:'driver'}),true)
const stopped=beginAttempt(codes,id,rules)
Object.assign(stopped,{exposures:[0],reason:'hidden'})
assert.notEqual(a.id,stopped.id)
data.attempts.push(stopped)
for(const edit of [{exposures:[0,0]},{exposures:[]},{probeMs:4009},{answer:'unknown'},{confidence:101},{firstMs:2500},{participant:''},{story:'unknown'}]){
 assert.throws(()=>validateBelief({...data,attempts:[{...a,...edit}]}))
}
assert.throws(()=>validateBelief({...data,attempts:[a,a]}))
assert.throws(()=>validateBelief({...data,planned:['unknown']}))
sample.freeze=await freeze(sample,'Test response contrast','planned')
assert.deepEqual(evidenceChanges(sample).changes,[])
data.rules=alternative;data.planned=[]
assert.deepEqual(evidenceChanges(sample).changes,['Theory cases','Theory rules'])
assert.equal(a.rules[0].silent,100)
const screening=screeningRows(data.rules)
assert.equal(screening.length,73)
assert.ok(screening.every(row=>row.length===screening[0].length))
assert.ok(screening.find(r=>r[2]===id).includes('driver|driver'))
assert.equal(beliefRows(data).length,3)
assert.equal(csv(screeningRows(data.rules)),csv(screeningRows(data.rules)))
assert.equal(JSON.parse(writeJSON(sample)).belief.attempts[0].participant,'001')
const file=new File([await writeExcel(sample,report(sample,[]))],'study.xlsx')
assert.deepEqual((await readTables(file)).study.belief,data)
const bundle=await JSZip.loadAsync(await makePack(sample,[],null,''))
assert.equal(await bundle.file('theory-responses.csv').async('string'),csv(beliefRows(data)))
assert.equal(await bundle.file('theory-predictions.csv').async('string'),csv(screeningRows(data.rules)))
console.log('PASS first/final choices, unknowns, interruptions, codes, invalid imports, planned vs edited rules, study JSON, XLSX and ZIP')
