import {dryRun,digest,freeze} from '../wet-freeze.js'
import {blankStudy} from '../wet-example.js'
import {writeJSON} from '../wet-io.js'
import {studioBrowser} from './studio.mjs'
import {mkdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const spec={n:51,seed:8592,baseline:45,effect:3,sd:8,rho:1,missing:0,unit:'km/h'}
const reference=dryRun(spec)
assert.deepEqual(reference,dryRun({...spec}))
assert.equal(reference.complete,51)
assert.ok(Math.abs(reference.mean-3)<1e-8)
assert.equal(dryRun({...spec,missing:100}).mean,null)
assert.throws(()=>dryRun({...spec,rho:1.02}))
const study=blankStudy()
study.freeze=await freeze(study,'Contrast A and B','planned')
assert.equal(await digest(study.freeze.text),study.freeze.digest)
assert.equal(study.freeze.digest,JSON.parse(writeJSON(study)).freeze.digest)
await assert.rejects(()=>freeze(study,'Change after observation','exploratory'))
console.log('PASS seeded paired synthetic outcomes, missingness and frozen copy')
const dir='tools/.checks/workbench/'
mkdirSync(dir,{recursive:true})
const browser=await studioBrowser()
try{
 const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
 page.setDefaultTimeout(7500)
 const url=new URL('workbench.html?step=protocols',process.env.PREVIEW_URL||'http://127.0.0.1:5199/').href
 await page.goto(url)
 const click=s=>page.locator(s).click(),get=s=>page.locator(s)
 await click('#protocolFreeze details:first-child summary')
 await get('#freeze textarea').fill('Compare two assigned conditions with valid measurements.')
 const [f]=await Promise.all([page.waitForEvent('download'),click('#freeze button')])
 await f.saveAs(dir+'frozen.json')
 const original=JSON.parse(readFileSync(dir+'frozen.json'))
 await click('#protocolFreeze details:first-child summary')
 await get('#deviation textarea').fill('Documented deviation')
 await click('#deviation button')
 await click('#protocolFreeze details:last-child summary')
 for(const [k,v] of Object.entries(spec))await get('#dry [name='+k+']').fill(String(v))
 await click('#dry button')
 assert.match(await get('#hypothetical').innerText(),/51 \/ 51/)
 const [saved]=await Promise.all([page.waitForEvent('download'),click('#saveStudy')])
 await saved.saveAs(dir+'dry.json')
 const reopened=JSON.parse(readFileSync(dir+'dry.json'))
 assert.equal(reopened.freeze.deviations.length,1)
 assert.equal(original.text,reopened.freeze.text)
 assert.equal(reopened.sources.length,0)
 reopened.freeze.text=reopened.freeze.text.replace('Compare','Changed')
 await get('#files').setInputFiles({name:'tampered.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(reopened))})
 await get('#notice.error').waitFor()
 assert.match(await get('#notice').innerText(),/digest mismatch/)
 console.log('PASS phone controls, separate deviations, no observations fabricated, digest mismatch rejected')
}finally{await browser.close()}
