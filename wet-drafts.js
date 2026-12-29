import {draftSlot} from './wet-drafts-store.js'
import {writeJSON,validateStudy} from './wet-io.js'
import {digest} from './wet-freeze.js'

// Recovery is independent of exporting. Only committed changes to the study
// itself are eligible, never ctx.videos, file handles or unsubmitted forms.
export function createDrafts(ctx,{hasStudy,restore}){
 let stamp=null,linked=false,enabled=false,checked=false,pending=false
 let busy='',error='',panel
 const q=s=>panel.querySelector(s)
 function paint(){
  const status=error?'Auto-save off · Check recovery':
    busy==='write'?'Saving draft…':busy==='remove'?'Deleting draft…':busy==='load'?'Restoring draft…':
    enabled?(stamp?'Auto-save on · Saved '+new Date(stamp.at).toLocaleTimeString():'Auto-save on · Waiting for first change'):
    !checked?'Checking this browser…':stamp?(linked?'Auto-save off · Draft kept':'Auto-save off · Draft available'):'Auto-save off'
  const badge=document.querySelector('#draftStatus')
  if(badge){
   badge.hidden=!enabled&&!error&&!hasStudy()
   badge.textContent=!checked&&!error?'Auto-save off':status
   badge.classList.toggle('draft-off',!enabled&&!error)
   badge.classList.toggle('draft-error',!!error)
  }
  if(!panel?.isConnected)return
  const actionFocused=panel.querySelector('button:focus')
  q('#draftLabel').textContent=status
  panel.classList.toggle('draft-error',!!error)
  q('#draftError').hidden=!error
  q('#draftError').textContent=error
  q('#draftSaved').hidden=!stamp
  q('#draftSaved').textContent=stamp?'Saved '+new Date(stamp.at).toLocaleString()+'. '+
   (enabled?'Turning off auto-save keeps this draft.':linked?'Resume to save new changes here.':'Restore or delete this draft before saving another study.'):''
  q('#draftEnable').hidden=!checked||enabled||!!(stamp&&!linked)
  q('#draftEnable').textContent=stamp?'Resume auto-save':'Enable auto-save'
  q('#draftDisable').hidden=!enabled
  q('#draftRestore').hidden=!stamp||enabled
  q('#draftDelete').hidden=!stamp
  q('#draftRetry').hidden=checked
  for(const button of panel.querySelectorAll('button'))button.disabled=!!busy
  if(error||(stamp&&!linked))panel.open=true
  if(actionFocused&&(actionFocused.hidden||actionFocused.disabled))q('summary').focus({preventScroll:true})
 }
 async function run(action){
  if(busy)return
  busy=action;error=''
  paint()
  const origin=panel
  try{
   pending=false
   const result=await draftSlot(action,stamp,action==='write'?writeJSON(ctx.study):null)
   checked=true
   stamp=result.stamp
   if(result.conflict&&(action!=='inspect'||linked||enabled)){
    enabled=linked=false
    error='The draft changed in another tab. This study is still in memory. Save a JSON copy before switching.'
   }else if(action==='load'){
    const study=validateStudy(JSON.parse(result.snapshot))
    if(study.freeze&&await digest(study.freeze.text)!==study.freeze.digest)throw Error('Frozen plan digest mismatch')
    if(origin?.isConnected&&restore(study)){
     linked=true
     q('summary').focus({preventScroll:true})
     ctx.notice('Draft restored. Resume auto-save to keep changes. Reattach any videos in Import.')
    }
   }else if(action==='write')linked=true
   else if(action==='remove'){
    linked=enabled=false
    ctx.notice('Browser draft deleted. The open study is unchanged.')
   }
  }catch(err){
   enabled=false
   if(action==='inspect'){
    checked=false
    error='Browser storage is unavailable. Use Save study to download JSON or retry here.'
   }else if(action==='load')error='Could not restore a valid study. The open study is unchanged. Check your exported files.'
   else if(action==='remove')error='Could not delete the draft. Retry before leaving this device.'
   else error=(err?.name==='QuotaExceededError'?'Browser storage is full. ':'Could not save this draft. ')+
      'Auto-save is off. Save a JSON copy now.'
  }finally{
   busy=''
   paint()
   if(enabled&&pending)run('write')
  }
 }
 function mount(host){
  panel=document.createElement('details')
  panel.className='panel draft-panel'
  panel.id='recovery'
  panel.innerHTML='<summary>Auto-save &amp; recovery <span id="draftLabel" role="status"></span></summary>'+
    '<p role="alert" id="draftError" hidden></p><p id="draftSaved" hidden></p>'+
    '<p class="hint" id="draftPrivacy">This browser keeps one draft, including sensitive raw measurements, notes and filenames. People using this profile and other pages on the same origin (protocol, host and port) can read it. Avoid shared devices.</p>'+
    '<p class="hint">Only confirmed changes are saved. No uploads, videos or camera permissions. Reattach videos in Import. Auto-save starts off for each new, opened or restored study. Keep a Study JSON copy in case browser data is cleared.</p>'+
    '<div class="actions"><button id="draftEnable" aria-describedby="draftPrivacy">Enable auto-save</button>'+
    '<button id="draftDisable">Turn off auto-save</button><button id="draftRestore">Restore draft</button>'+
    '<button id="draftDelete">Delete draft</button><button id="draftRetry">Retry storage</button></div>'
  host.prepend(panel)
  q('#draftEnable').onclick=()=>{
   error='';enabled=true
   if(hasStudy())run('write')
   else paint()
  }
  q('#draftDisable').onclick=()=>{enabled=false;paint()}
  q('#draftRestore').onclick=()=>run('load')
  q('#draftDelete').onclick=()=>{
   if(confirm('Permanently delete the browser draft saved '+new Date(stamp.at).toLocaleString()+' and turn off auto-save? The open study and downloaded files will stay unchanged.'))run('remove')
  }
  q('#draftRetry').onclick=()=>run('inspect')
  paint()
  if(!checked&&!busy)run('inspect')
 }
 function status(heading){
  const button=document.createElement('button')
  button.id='draftStatus'
  button.setAttribute('aria-live','polite')
  button.title='Manage auto-save and recovery on the Study page'
  button.onclick=()=>{
   ctx.go('study')
   if(panel?.isConnected){panel.open=true;q('summary').focus()}
  }
  heading.append(button)
  paint()
 }
 // Verify the revision when returning from another tab, including bfcache.
 window.addEventListener('focus',()=>{
  if(checked&&!busy&&!error&&(linked||panel?.isConnected))run('inspect')
 })
 return {
  mount,status,
  changed(){if(enabled){pending=true;if(!busy)run('write')}},
  get busy(){return !!busy&&busy!=='inspect'},
  release(){enabled=linked=pending=false;error=''}
 }
}
