import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {build} from 'esbuild';

const pages=process.argv.includes('--pages');
const read=p=>fs.readFileSync(p,'utf8');
const b64=p=>fs.readFileSync(p).toString('base64');
const data={occlusion:JSON.parse(read('assets/occlusion.json'))};
// The web build streams the binary models independently. The offline file
// keeps the original self-contained format for use in presentation rooms.
if(!pages&&fs.existsSync('assets/ar-scenes'))data.arThumbs=Object.fromEntries(fs.readdirSync('assets/ar-scenes').filter(p=>p.endsWith('.webp')).map(p=>[p.slice(0,-5),'data:image/webp;base64,'+b64('assets/ar-scenes/'+p)]));
if(pages)data.models={driver:'./assets/driver.glb',seat:'./assets/seat.glb'};
else Object.assign(data,{driver:b64('assets/driver.glb'),seat:b64('assets/seat.glb')});
const {outputFiles:[script]}=await build({entryPoints:['app.js'],bundle:true,write:false,minify:true,target:'es2021',format:'iife',legalComments:'inline'});
const roboto=b64('node_modules/@fontsource-variable/roboto/files/roboto-latin-wght-normal.woff2');
const css='@font-face{font-family:Roboto;font-weight:100 900;src:url(data:font/woff2;base64,'+roboto+') format("woff2")}'+read('app.css');
const labStyles=fs.readdirSync('.').filter(p=>p.endsWith('-lab.css')&&(!p.startsWith('wet-')||p==='wet-view-layout-lab.css')).sort().map(read).join('\n');
// Fingerprint the inputs before inserting this metadata to avoid a self-referential hash.
const sha256=bytes=>createHash('sha256').update(bytes).digest('hex');
data.arBuild={format:pages?'web':'standalone',algorithm:'SHA-256',
 build:sha256(JSON.stringify([script.text,css+labStyles,read('tools/viewer.template')])),
 scope:'Bundled simulator JavaScript, CSS and viewer template. Procedural graphics are part of the script.',
 assets:Object.fromEntries(['driver.glb','seat.glb','occlusion.json'].map(name=>[name,sha256(fs.readFileSync('assets/'+name))])),
 assetScope:'Expected model and geometry inputs at build time. Not a runtime integrity check.'};
const notice=['licenses/AvatarStudio.txt','licenses/CharBaby.txt','licenses/THIRD_PARTY_NOTICES.md','node_modules/three/LICENSE','node_modules/@fontsource-variable/roboto/LICENSE']
 .map(read).join('\n').replace(/[ \t]+$/gm,'');
const original=!pages&&fs.existsSync('assets/driver-reference.png');
const portrait=original?'assets/driver-reference.png':'assets/driver-portrait.png';
const image=path=>pages?'data-src="./'+encodeURI(path)+'"':'src="data:image/png;base64,'+b64(path)+'"';
const html=read('tools/viewer.template')
 .replace('./assets/favicon.svg',path=>pages?path:'data:image/svg+xml;base64,'+b64('assets/favicon.svg'))
 .replace('<!--wordmark-->',()=>read('assets/wordmark.svg').trim())
 .replace('<!--reference-->',()=>image(portrait)+(original?'':' data-rendered'))
 .replace('<!--concept-->',()=>image('DriverScope vehicle concept.png'))
 .replace('<!--css-->',()=>'<style>'+css+labStyles+'</style>')
 .replace('<!--js-->',()=>'<script>window.BIN='+JSON.stringify(data)+'</script><script>'+script.text.replaceAll('</script','<\\/script')+'</script>')
 .replace('<!--notice-->',()=>'<template id="licenses">'+notice.replaceAll('<','&lt;')+'</template>');
fs.writeFileSync(pages?'index.html':'DriverScope.html',html);
if (pages) {
 const {outputFiles:[bench]}=await build({entryPoints:['workbench.js'],loader:{'.py':'text'},bundle:true,write:false,minify:true,target:'es2021',format:'iife',legalComments:'inline'});
 const sheets=['workbench.css','belief-scene-lab.css','workbench-entry-lab.css',...fs.readdirSync('.').filter(p=>p.startsWith('wet-')&&p.endsWith('-lab.css')).sort()];
 const licenses=['node_modules/exceljs/LICENSE','node_modules/papaparse/LICENSE','node_modules/jszip/LICENSE.markdown','node_modules/three/LICENSE','node_modules/@fontsource-variable/roboto/LICENSE'].map(read).join('\n');
 fs.writeFileSync('workbench.html',read('tools/workbench.template')
  .replace('<!--brand-->',()=>html.match(/<a id="brandHome"[\s\S]*?<\/a>/)[0])
  .replace('<!--css-->',()=>'<style>'+css.slice(0,css.indexOf('}')+1)+sheets.map(read).join('\n')+'</style>')
  .replace('<!--notice-->',()=>'<template id="licenses">'+licenses.replaceAll('<','&lt;')+'</template>')
  .replace('<!--js-->',()=>'<script>'+bench.text.replaceAll('</script','<\\/script')+'</script>'));
}
