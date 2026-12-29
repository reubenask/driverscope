// The web and offline builds supply baked occlusion, so the renderable hair
// is addGroom's "Swept waves". Preserve the original cards and their morphs,
// dropping only their private texture. No geometry or image is re-encoded.
//
// From the project root, run node tools/check-hair-loading.mjs to test.
// Add --write to regenerate assets/driver.glb from the pinned original.
// A source archive without Git history can use --original /path/to/old.glb.
// Build the Pages edition first for the paired browser checks (npm run build:pages).
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {Scene} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {dress} from '../rig.js';
import {sample} from '../motion.js';
import {addGroom} from '../hair.js';
import {faceFinish} from '../finish.js';
import {studioBrowser} from './studio.mjs';

const file='assets/driver.glb',dir='tools/.checks/hair-loading/';
const baseline='525b53fab4b3915513dfbb5b1c8c4b55cbd0c138';
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const arg=process.argv.indexOf('--original');
function fromGit(){
 const args=['show',baseline+':'+file],options={maxBuffer:8*1024*1024,stdio:'pipe'};
 try{return execFileSync('git',args,options)}
 catch(error){
  // An Intel Node under Rosetta can inherit the wrong arch for Apple's git.
  if(process.platform!=='darwin'||process.arch!=='x64'||!error.stderr?.includes('missing compatible architecture'))throw error;
  return execFileSync('/usr/bin/arch',['-arm64','git',...args],options);
 }
}
const original=arg>=0?readFileSync(process.argv[arg+1]):fromGit();
assert.equal(hash(original),'64268e52a6f91821b7e0fd21b13782cb68e169e4c42523154086037fd6950c58');

function parse(bytes){
 assert.equal(bytes.toString('ascii',0,4),'glTF');
 assert.equal(bytes.readUInt32LE(4),2);
 assert.equal(bytes.readUInt32LE(8),bytes.length);
 const end=20+bytes.readUInt32LE(12);
 const doc=JSON.parse(bytes.toString('utf8',20,end)),bin=bytes.subarray(end+8);
 assert.equal(bytes.readUInt32LE(end),bin.length);
 assert.deepEqual(doc.buffers,[{byteLength:bin.length}]);
 const payload=i=>{
  const {byteOffset:at=0,byteLength:n}=doc.bufferViews[i];
  assert.ok(at%4===0&&at+n<=bin.length);
  return bin.subarray(at,at+n);
 };
 return {doc,bin,payload};
}

function optimize(){
 const {doc,bin}=parse(original);
 const image=doc.images.findIndex(i=>i.name==='m002_opacity_color');
 const texture=doc.textures.findIndex(t=>t.extensions.EXT_texture_webp.source===image);
 const material=doc.materials.findIndex(m=>m.name==='m002_opacity');
 const hair=doc.nodes.find(n=>n.name==='Hair');
 assert.deepEqual(doc.nodes.filter(n=>n.mesh===hair.mesh),[hair]);
 assert.deepEqual(doc.meshes.filter(m=>m.primitives.some(p=>p.material===material)),[doc.meshes[hair.mesh]]);
 const pbr=doc.materials[material].pbrMetallicRoughness;
 assert.deepEqual(pbr.baseColorTexture,{index:texture});
 delete pbr.baseColorTexture;
 pbr.baseColorFactor=[1,1,1,0]; // avoid opaque cards in a generic glTF viewer

 // This exact source has only WebP sources and non-sparse accessors. Refuse
 // to drop a shared resource. Compact each affected index space once.
 function shift(object,key,index){
  assert.notEqual(object[key],index,'Resource is still in use');
  if(object[key]>index)object[key]--;
 }
 doc.textures.splice(texture,1);
 for(const m of doc.materials){
  const p=m.pbrMetallicRoughness;
  for(const slot of [m.normalTexture,p.baseColorTexture,p.metallicRoughnessTexture])
   if(slot)shift(slot,'index',texture);
 }
 const [{bufferView:view}]=doc.images.splice(image,1);
 for(const t of doc.textures)shift(t.extensions.EXT_texture_webp,'source',image);
 for(const ref of [...doc.images,...doc.accessors])shift(ref,'bufferView',view);
 const [{byteOffset:start,byteLength:length}]=doc.bufferViews.splice(view,1);
 assert.equal(length,961234);
 const removed=Math.ceil(length/4)*4;
 for(const v of doc.bufferViews)if(v.byteOffset>start)v.byteOffset-=removed;
 doc.buffers[0].byteLength-=removed;
 const json=JSON.stringify(doc),padded=Buffer.from(json+' '.repeat((4-Buffer.byteLength(json)%4)%4));
 const header=Buffer.from(original.subarray(0,20));
 header.writeUInt32LE(28+padded.length+bin.length-removed,8);
 header.writeUInt32LE(padded.length,12);
 const binaryHeader=Buffer.from('    BIN\0');
 binaryHeader.writeUInt32LE(bin.length-removed);
 return Buffer.concat([header,padded,binaryHeader,bin.subarray(0,start),bin.subarray(start+removed)]);
}

const optimized=optimize(),before=parse(original),after=parse(optimized);
const stored=readFileSync(file);
if(!stored.equals(optimized)){
 assert.ok(process.argv.includes('--write'),'Use --write to regenerate the web model');
 assert.ok(stored.equals(original),'Refusing to overwrite an unrelated driver model');
}
for(const key of ['nodes','meshes','skins','scenes','samplers'])
 assert.deepEqual(after.doc[key],before.doc[key]);
assert.equal(after.doc.accessors.length,145);
for(const [i,a] of after.doc.accessors.entries()){
 const old=before.doc.accessors[i];
 assert.deepEqual({...a,bufferView:old.bufferView},old);
 assert.ok(after.payload(a.bufferView).equals(before.payload(old.bufferView)),'Accessor '+i);
}
function imageNames({doc},m){
 const p=m.pbrMetallicRoughness;
 return [m.normalTexture,p.baseColorTexture,p.metallicRoughnessTexture].map(slot=>
  slot&&doc.images[doc.textures[slot.index].extensions.EXT_texture_webp.source].name);
}
for(const [i,m] of after.doc.materials.entries())if(m.name!=='m002_opacity')
 assert.deepEqual(imageNames(after,m),imageNames(before,before.doc.materials[i]));
assert.equal(after.doc.images.length,11);
for(const image of after.doc.images){
 assert.notEqual(image.name,'m002_opacity_color');
 const old=before.doc.images.find(o=>o.name===image.name);
 assert.ok(after.payload(image.bufferView).equals(before.payload(old.bufferView)),image.name);
}

// Verify the actual layer mask, visible groom and independent lash attachment
// with the production rig. Exercise the texture decoders below in Chromium.
globalThis.ProgressEvent??=class{};
const model=structuredClone(after.doc);
model.buffers[0].uri='data:application/octet-stream;base64,'+after.bin.toString('base64');
for(const key of ['images','textures','extensionsUsed','extensionsRequired'])delete model[key];
model.materials=model.materials.map(({name})=>({name}));
const {scene}=await new GLTFLoader().parseAsync(JSON.stringify(model),'');
const driver=dress(scene),world=new Scene();
world.add(scene);
driver.pose(sample(0));
faceFinish(driver);
const update=addGroom(driver,world);
for(const t of [0,5.45,26.84]){
 driver.pose(sample(t));update();
 assert.equal(scene.getObjectByName('Hair').layers.mask,0);
 for(const name of ['Body','Upper lashes','Swept waves']){
  const mesh=world.getObjectByName(name);
  assert.ok(mesh.visible&&mesh.layers.isEnabled(0),name);
 }
}
console.log('PASS 145 accessors, 11 remaining images, material bindings, hidden cards, visible face, lashes and groom');
console.log(original.length,'→',optimized.length,'bytes, saved',original.length-optimized.length,hash(optimized));

mkdirSync(dir,{recursive:true});
const browser=await studioBrowser();
async function frames(label,bytes){
 const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
 const errors=[],result={};
 page.on('pageerror',err=>errors.push(err.message));
 page.on('console',m=>{if(m.type()==='error'||/couldn.t load texture/i.test(m.text()))errors.push(m.text())});
 page.on('requestfailed',r=>errors.push(r.url().slice(0,120)));
 let requests=0;
 // Same unmodified web entry point and renderer, two isolated local contexts.
 await page.route('http://127.0.0.1:8137/**',route=>{
  const name=new URL(route.request().url()).pathname.slice(1)||'index.html';
  if(name===file){
   requests++;
   return route.fulfill({body:bytes,contentType:'model/gltf-binary'});
  }
  if(!['index.html','assets/seat.glb','assets/favicon.svg'].includes(name))return route.abort();
  return route.fulfill({path:name});
 });
 await page.goto('http://127.0.0.1:8137/?view=face&tracking=off');
 await page.waitForSelector('body[data-ready=yes]',{timeout:90000});
 async function capture(name,time){
  await page.locator('#time').fill(String(time));
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))));
  assert.equal(Number(await page.locator('#time').inputValue()),time);
  assert.equal(await page.locator('#eyes').textContent(),sample(time).eyeState);
  assert.equal(await page.locator('#gaze').textContent(),sample(time).zone);
  assert.equal(await page.locator('body').getAttribute('data-view'),['eyes','closed'].includes(name)?'eyes':'face');
  const png=await page.locator('#webgl').evaluate(c=>c.toDataURL('image/png').split(',')[1]);
  const data=Buffer.from(png,'base64');
  assert.ok(data.length>80000,'Missing close-up '+name);
  writeFileSync(dir+label+'-'+name+'.png',data);
  result[name]=hash(data);
 }
 await capture('face',0);
 await capture('mirror',5.45);
 await capture('expression',26.84);
 await page.locator('#partList [data-part=eyes]').click();
 await page.waitForTimeout(750); // 570 ms preset camera move
 await capture('eyes',0);
 await capture('closed',26.84);
 assert.equal(new Set(Object.values(result)).size,5,'All views must be distinct');
 assert.equal(requests,1);
 assert.deepEqual(errors,[]);
 await page.close();
 return result;
}
try{
 const a=await frames('before',original),b=await frames('after',optimized);
 assert.deepEqual(b,a,'Driver close-up pixels changed');
 console.log('PASS five identical WebGL captures with no loading errors',b);
}finally{await browser.close()}
if(!stored.equals(optimized)){
 assert.ok(readFileSync(file).equals(original),'File changed during checks');
 writeFileSync(file,optimized);
}
