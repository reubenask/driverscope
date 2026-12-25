import {chromium} from 'playwright';
export async function studioBrowser(){
 if(process.platform==='darwin'&&!process.env.SOFTWARE_GL){
  try{return await chromium.launch({channel:'chromium',args:['--enable-gpu','--ignore-gpu-blocklist','--enable-gpu-rasterization','--enable-zero-copy','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--use-angle=metal']})}catch(e){console.warn(e.message)}
 }
 return chromium.launch({args:['--enable-unsafe-swiftshader','--disable-dev-shm-usage','--use-angle=swiftshader']});
}
