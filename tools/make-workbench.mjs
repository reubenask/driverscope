import fs from 'node:fs'
import {bodyOnly,vehicleOnly} from '../wet-replay-fixtures.js'
import {writeJSON} from '../wet-io.js'
import Excel from 'exceljs/dist/exceljs.min.js'
const dir='examples/workbench/'
fs.mkdirSync(dir,{recursive:true})
for(const [name,study] of [['vehicle',vehicleOnly()],['body',bodyOnly()]])fs.writeFileSync(dir+name+'.json',writeJSON(study))
const book=new Excel.Workbook()
book.created=book.modified=new Date('2000-01-01T00:00:00Z')
const controls=[['time_s','applied_steer_deg','applied_brake_pct','applied_throttle_pct','valid']]
const eyes=[['time_ms','gaze_x_normalized','aoi','valid']]
for(let i=0;i<720;i++){
 controls.push([i/60,Math.round(68*Math.sin(i/50)),i%120<12?12:0,24,1])
 if(i%2===0&&(i<240||i>=270))eyes.push([250+i/60*1000,.5+.28*Math.sin(i/38),i%120<30?'Mirror':'Road',i%120===88?0:1])
}
book.addWorksheet('Controls').addRows(controls)
book.addWorksheet('Eyes').addRows(eyes)
fs.writeFileSync(dir+'fictional.xlsx',await book.xlsx.writeBuffer())
for(const [key,list] of Object.entries({controls,eyes}))fs.writeFileSync(dir+key+'.csv',list.map(row=>row.join(',')).join('\n')+'\n')
