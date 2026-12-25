// Optional local launch for browsers that preview or download HTML files.
// Serve only the self-contained simulator, on this computer only.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const file=new URL('../DriverScope.html',import.meta.url);
const server=createServer(async(req,res)=>{
 const path=req.url.split('?')[0];
 if(!['GET','HEAD'].includes(req.method)||!['/','/DriverScope.html'].includes(path)){
  res.writeHead(path==='/favicon.ico'?204:404).end();return;
 }
 try{
  const html=await readFile(file);
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':html.length,
    'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  res.end(req.method==='HEAD'?undefined:html);
 }catch{res.writeHead(503).end('Build DriverScope.html before opening the simulation.')}
});
server.listen(Number(process.env.PORT||4186),'127.0.0.1',()=>{
 console.log('DriverScope is available on this Mac at http://127.0.0.1:'+server.address().port+'/');
});
