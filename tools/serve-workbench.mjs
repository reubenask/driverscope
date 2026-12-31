import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
const port=Number(process.env.PORT||5199)
const mime={webp:'image/webp',html:'text/html; charset=utf-8',svg:'image/svg+xml',glb:'model/gltf-binary',png:'image/png',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',csv:'text/csv',json:'application/json'}
createServer(async(req,res)=>{
 try{
  const path=decodeURIComponent(req.url.split('?')[0]).slice(1)||'index.html'
  if(!['GET','HEAD'].includes(req.method)||!/^(?:(?:index|workbench)\.html|DriverScope vehicle concept\.png|assets\/ar-scenes\/[a-z0-9-]+\.webp|assets\/[\w-]+\.(?:png|svg|glb)|examples\/(?:workbench\/)?[\w.-]+\.(?:xlsx|json|csv))$/.test(path))throw Error()
  const file=await readFile(new URL('../'+path,import.meta.url))
  res.writeHead(200,{'Content-Type':mime[path.split('.').at(-1)],'Cache-Control':'no-store','Content-Length':file.length,'X-Content-Type-Options':'nosniff'})
  res.end(req.method==='HEAD'?undefined:file)
 }catch{res.writeHead(404).end()}
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/workbench.html'))
