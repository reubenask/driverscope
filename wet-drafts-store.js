// One recovery slot per browser origin. Only the revision and time are read on
// startup. No study contents are read until the user chooses Restore.
const database='driverscope-workbench-recovery'
const storeName='draft'

function openStore(create){
 return new Promise((resolve,reject)=>{
  const request=indexedDB.open(database,1)
  let absent=false,blocked=false
  request.onblocked=()=>{blocked=true;reject(Error('Storage blocked'))}
  request.onupgradeneeded=()=>{
   // A check on a fresh browser must not leave even an empty database.
   if(!create||blocked){
    absent=true
    request.transaction.abort()
   }else request.result.createObjectStore(storeName)
  }
  request.onerror=()=>absent?resolve(null):reject(request.error)
  request.onsuccess=()=>blocked?request.result.close():resolve(request.result)
 })
}

export async function draftSlot(action,expected=null,snapshot=null){
 const db=await openStore(action==='write'&&!expected)
 if(!db)return {stamp:null,conflict:!!expected}
 try{
  return await new Promise((resolve,reject)=>{
   const edit=action==='write'||action==='remove'
   const tx=db.transaction(storeName,edit?'readwrite':'readonly')
   const store=tx.objectStore(storeName)
   const read=store.get('stamp')
   let stamp=null,conflict=false,body,failure
   tx.onabort=()=>reject(failure||tx.error||Error('Recovery transaction aborted'))
   tx.oncomplete=()=>resolve({stamp,conflict,snapshot:body?.result})
   read.onsuccess=()=>{
    try{
     stamp=read.result??null
     if(stamp&&(!stamp.id||!Number.isFinite(stamp.at)))throw Error('Invalid draft metadata')
     // The check and the write/delete share one transaction. Two tabs cannot
     // silently clobber one another or resurrect a draft after it was deleted.
     conflict=(stamp?.id??null)!==(expected?.id??null)
     if(conflict||action==='inspect')return
     if(action==='load')body=store.get('snapshot')
     if(action==='write'){
      stamp={at:Date.now(),id:Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}
      store.put(snapshot,'snapshot')
      store.put(stamp,'stamp')
     }
     if(action==='remove'){
      store.clear()
      stamp=null
     }
    }catch(error){failure=error;tx.abort()}
   }
  })
 }finally{db.close()}
}
