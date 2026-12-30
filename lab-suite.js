import {icon} from './icons.js';
import {mountCameras} from './camera-lab.js';
import {mountInteraction} from './interaction-lab.js';
import {mountWarnings} from './warning-lab.js';
import {mountAR} from './ar-lab.js';
import {mountComprehension} from './comprehension-lab.js';
import {mountSync} from './sync-lab.js';
import {mountEnvironment} from './environment-lab.js';
import {mountSynthetic} from './synthetic-lab.js';

const labs={
 cameras:['Compare cameras',mountCameras],
 interaction:['Who is in control',mountInteraction],
 warnings:['Warnings',mountWarnings],
 ar:['AR windscreen',mountAR],
 sync:['Signal timing',mountSync],
 comprehension:['Comprehension',mountComprehension],
 environment:['Environment & weather',mountEnvironment],
 synthetic:['Synthetic drivers',mountSynthetic],
};
export function download(name,text){
 const link=document.createElement('a');
 const mime=name.endsWith('.json')?'application/json':'text/csv';
 link.href=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));
 link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);
}
export function createLabs(context){
 const entry=document.createElement('button');
 entry.id='openLabs';entry.title='Open simulation tools';entry.setAttribute('aria-label',entry.title);
 entry.setAttribute('aria-haspopup','dialog');
 const brand='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>';
 const label=brand+'<span>Tools</span>';
 entry.innerHTML=label;
 document.getElementById('experimental').before(entry);
 const dialog=document.createElement('dialog');
 dialog.id='labStudio';dialog.setAttribute('aria-label','Simulation tools');
 dialog.innerHTML=`<div class="labBar"><strong>${brand}Tools</strong>
 <div class="labTabs">${Object.entries(labs).map(([id,[title]])=>`<button data-lab="${id}">${title}</button>`).join('')}</div>
 <button id="labClose" aria-label="Close simulation tools" autofocus>${icon('close')}</button></div><div id="labBody"></div>`;
 document.body.append(dialog);
 const host=dialog.querySelector('#labBody'),tabs=dialog.querySelectorAll('[data-lab]');
 let current=null,selected='cameras',pending=null,fromDrive=false;
 const memory={environment:context.environment,interaction:context.interaction,warningPrefs:context.warningPrefs};
 function showOrbit(frame,playing,drive){
  fromDrive=false;
  dialog.close();
  context.showOrbit(frame,playing,drive);
 }
 function edit(config,time,accept){
  fromDrive=false;
  dialog.close();
  const restore=context.edit(config,time);
  pending=sensors=>{accept(sensors);restore()};
  entry.title='Apply camera changes and return to Compare cameras';
  entry.setAttribute('aria-label',entry.title);
  entry.innerHTML=brand+'<span>Apply changes</span>';entry.classList.add('applying');
 }
 function open(id=selected,params=new URLSearchParams()){
  if(!Object.hasOwn(labs,id))id='cameras';
  if(!dialog.open&&!pending){
   memory.incomingDrive=context.getDrive?.();
   fromDrive=!!memory.incomingDrive&&id==='environment';
  }
  if(pending){
   pending(context.getSensors());pending=null;
   entry.title='Open simulation tools';entry.setAttribute('aria-label',entry.title);
   entry.innerHTML=label;entry.classList.remove('applying');
  }
  current?.close?.();current=null;
  selected=id;host.replaceChildren();dialog.dataset.lab=id;
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.lab===id));
  if(!dialog.open)dialog.showModal();
  const mount=labs[id][1];
  current=mount(host,{...context,edit,params,memory,download,open,showOrbit,
   openReplay(data,name){
    fromDrive=false;
    dialog.addEventListener('close',()=>context.openReplay(data,name),{once:true});
    dialog.close();
   }
  });
  // Keep the original teaching diagrams inside the corresponding study.
  // Restore the main scene before moving it to a different dialog.
  if(id==='cameras'||id==='sync'){
   const sketch=document.createElement('button');
   sketch.id='simple-'+id;
   sketch.textContent=id==='cameras'?'Placement sketch':'Twin signals';
   sketch.onclick=()=>{
    const time=current.exampleTime;
    dialog.addEventListener('close',()=>context.openExample(id==='cameras'?'cameras':'signals',time),{once:true});
    dialog.close();
   };
   host.querySelector('.labActions').prepend(sketch);
  }
  host.scrollTop=0;
 }
 for(const tab of tabs)tab.onclick=()=>{if(tab.dataset.lab!==selected)open(tab.dataset.lab)};
 dialog.querySelector('#labClose').onclick=()=>dialog.close();
 dialog.onclose=()=>{
  if(dialog.open)return;
  if(selected==='warnings')selected='interaction';
  // Reopening Labs must never replace a changed drive with the pre-dialog
  // setup. Only resume a session that was already active in the main view.
  const drive=memory.continuous;
  if(fromDrive&&drive?.enabled&&document.body.dataset.ready==='yes'){
   context.resumeDrive(drive.run.config,drive.elapsed,selected==='environment'&&current?.playing);
  }
  fromDrive=false;
  current?.close?.();current=null;context.resume();
 };
 entry.onclick=()=>open(!pending&&context.getDrive?.()?'environment':selected);
 return {open,get active(){return dialog.open},tick(now){current?.tick?.(now)},invalidate(){current?.invalidate?.()}};
}
