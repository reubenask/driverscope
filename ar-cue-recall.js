// One opportunity per simulated road user at an answered pause. The grouping
// uses the cue the renderer emitted for that identity, not a planned switch,
// the pixels under a misplaced marker, or an inference about what was seen.
import {items} from './ar-drive.js'
import {runRows} from './ar-study.js'

const yes=value=>value?'yes':'no'
const cueOf=row=>row.shown_as==='nothing'?'none':
 row.shown_as==='marker'||row.shown_as==='line'?row.shown_as:''

function exclusion(row,group,stale,exposedOnly){
 if(!row.stop)return 'no_submitted_pause'
 if(!row.item)return row.reported==='yes'?'unmatched_report':'empty_scene'
 if(!Object.hasOwn(items,row.item))return 'unknown_item'
 // The researcher can nominate the speed sign as the target. Its role
 // column alone therefore cannot identify road users.
 if(items[row.item].icon==='limit')return 'sign'
 if(stale)return 'cue_after_exit'
 if(row.in_road==='no')return row.car_noticed==='yes'||row.display_false_alarm==='yes'?'false_detection':'absent'
 if(exposedOnly&&row.exposure_eligible!=='yes')return row.exposure_eligible==='unknown'?'exposure_unknown':'outside_exposure_rule'
 if(row.in_road!=='yes'||!group||!['yes','no'].includes(row.kind_match))return 'unknown'
 return ''
}

// Keep excluded rows auditable in both exports. A pause with a sign and one
// uncued person does not count as a mixed pause even if the sign has a cue.
export function cueRows(run,{mixedOnly=false,exposedOnly=false}={},source=runRows(run)){
 const byPause=new Map()
 const rows=source.map(row=>{
  const group=cueOf(row)
  const stale=row.display_stale_after_exit==='yes'
  const reason=exclusion(row,group,stale,exposedOnly)
  if(!reason){
   if(!byPause.has(row.stop))byPause.set(row.stop,new Set())
   byPause.get(row.stop).add(group==='none'?'uncued':'cued')
  }
  return {...row,
   selection:mixedOnly?'mixed':'all',denominator:exposedOnly?'exposure':'world',cue_group:group,wrong_lock:yes(!!row.locked_to),
   cue_after_exit:yes(stale),eligible:yes(!reason),exclusion:reason}
 })
 for(const row of rows){
  const mixed=byPause.get(row.stop)?.size===2
  row.mixed_pause=row.stop?yes(mixed):''
  row.selected_pause=yes(row.stop&&(!mixedOnly||mixed))
  if(!row.exclusion&&mixedOnly&&!mixed)row.exclusion='not_mixed'
  row.included=yes(!row.exclusion)
 }
 return rows
}

const bucket=()=>({total:0,recalled:0,located:0})
function count(bucket,row){
 bucket.total++
 if(row.kind_match==='yes'){
  bucket.recalled++
  if(row.zone_match==='yes')bucket.located++
 }
}

export function cueRecall(run,options={},rows=cueRows(run,options)){
 const out={withCue:bucket(),none:bucket(),marker:bucket(),line:bucket(),
  pauses:run.stops.length,mixedPauses:0,selectedPauses:0,
  wrongLocks:0,delayed:0,stale:0,extraReports:0,falseCues:0,excluded:0}
 const mixed=new Set()
 for(const row of rows){
  if(row.mixed_pause==='yes')mixed.add(row.stop)
  if(row.selected_pause!=='yes')continue
  if(row.wrong_lock==='yes')out.wrongLocks++
  if(row.delayed==='yes')out.delayed++
  if(row.cue_after_exit==='yes')out.stale++
  if(row.reported==='yes'&&row.kind_match!=='yes')out.extraReports++
  if(row.display_false_alarm==='yes')out.falseCues++
  if(row.included!=='yes'){out.excluded++;continue}
  count(out[row.cue_group],row)
  if(row.cue_group!=='none')count(out.withCue,row)
 }
 out.mixedPauses=mixed.size
 out.selectedPauses=options.mixedOnly?mixed.size:out.pauses
 return out
}
