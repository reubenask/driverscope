import fs from 'node:fs';
import {build} from 'esbuild';

const pages=process.argv.includes('--pages');
const read=p=>fs.readFileSync(p,'utf8');
const b64=p=>fs.readFileSync(p).toString('base64');
const data={occlusion:JSON.parse(read('assets/occlusion.json'))};
// The web build streams the binary models independently. The offline file
// keeps the original self-contained format for use in presentation rooms.
if(pages)data.models={driver:'./assets/driver.glb',seat:'./assets/seat.glb'};
else Object.assign(data,{driver:b64('assets/driver.glb'),seat:b64('assets/seat.glb')});
const {outputFiles:[script]}=await build({entryPoints:['app.js'],bundle:true,write:false,minify:true,target:'es2021',format:'iife',legalComments:'inline'});
let css=read('app.css');
for(const [font,path] of [['Inter','@fontsource-variable/inter/files/inter-latin-wght-normal.woff2'],['IBM','@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2']])css='@font-face{font-family:'+font+';font-weight:'+(font==='IBM'?'500':'100 900')+';src:url(data:font/woff2;base64,'+b64('node_modules/'+path)+') format("woff2")}'+css;
const notice=['licenses/AvatarStudio.txt','licenses/CharBaby.txt','licenses/THIRD_PARTY_NOTICES.md','node_modules/three/LICENSE','node_modules/@fontsource-variable/inter/LICENSE','node_modules/@fontsource/ibm-plex-mono/LICENSE'].map(read).join('\n');
const original=!pages&&fs.existsSync('assets/driver-reference.png');
const portrait=original?'assets/driver-reference.png':'assets/driver-portrait.png';
const image=path=>pages?'data-src="./'+encodeURI(path)+'"':'src="data:image/png;base64,'+b64(path)+'"';
const html=read('tools/viewer.template')
 .replace('<!--reference-->',()=>image(portrait)+(original?'':' data-rendered'))
 .replace('<!--concept-->',()=>image('DriverScope vehicle concept.png'))
 .replace('<!--css-->',()=>'<style>'+css+'</style>')
 .replace('<!--js-->',()=>'<script>window.BIN='+JSON.stringify(data)+'</script><script>'+script.text.replaceAll('</script','<\\/script')+'</script>')
 .replace('<!--notice-->',()=>'<template id="licenses">'+notice.replaceAll('<','&lt;')+'</template>');
fs.writeFileSync(pages?'index.html':'DriverScope.html',html);
