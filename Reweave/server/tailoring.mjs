import {lock} from './database.mjs'
import {fail,str,num} from './validation.mjs'
import {colors} from '../src/colors.mjs'
import {patterns,complexity,textiles,conditions,cut,rank,estimate,fits} from '../src/tailoring.mjs'

const tone=v=>colors.some(x=>x.label===v)
export function parseSpec(input){
 if(!input||!Object.hasOwn(patterns,input.kind)||typeof input.kind!=='string'||!tone(input.tone)||
  !complexity.includes(input.level)||!['무관',...textiles].includes(input.material))fail('제품과 색상, 소재, 난이도를 확인하세요.')
 return {kind:input.kind,tone:input.tone,material:input.material,level:input.level,
  width:num(input.width,200,5),height:num(input.height,200,5)}
}
export async function measure(sql,key,b){
 const [x]=await sql("SELECT id,material FROM items WHERE id=? AND route='custom' AND inspection='가공 가능' AND stock>0"+lock,[key])
 if(!x)fail('배정 전인 제작용 소재만 수정할 수 있습니다.',409)
 if(!tone(b.shade)||!conditions.includes(b.quality)||!textiles.includes(b.fabric)||b.fabric!==x.material)fail('소재, 원단 색상과 상태를 확인하세요.')
 const w=num(b.cmW,500),h=num(b.cmH,500)
 await sql('DELETE FROM fabric_sizes WHERE itemId=?',[key])
 await sql('INSERT INTO fabric_sizes VALUES(?,?,?,?,?,?)',[key,w,h,b.fabric,b.shade,b.quality])
 return {id:key}
}
const offered="SELECT f.* FROM fabric_sizes f JOIN items i ON i.id=f.itemId WHERE i.route='custom' AND i.stock>0 AND i.inspection='가공 가능'"
export async function suggest(sql,b){
 const spec=parseSpec(b)
 const pieces=await sql(offered)
 const matches=rank(spec,pieces).slice(0,3).map(p=>({...p,price:estimate(spec,p)}))
 return {spec,cut:cut(spec),matches,manual:estimate(spec,null)}
}
export async function savePlan(sql,key,b){
 const spec=parseSpec(b.spec)
 let piece=null
 if(b.choice){
  const [current]=await sql(offered+' AND f.itemId=?'+lock,[str(b.choice.itemId,20)])
  if(!current||!fits(spec,current)||['fabric','shade','quality','cmW','cmH'].some(k=>current[k]!==b.choice[k]))
   fail('추천 원단이 변경되었습니다. 원단을 다시 확인해 주세요.',409)
  piece=rank(spec,[current])[0]
 }
 const plan={spec,piece,price:estimate(spec,piece)}
 await sql('INSERT INTO tailoring_plans VALUES(?,?,?)',[key,JSON.stringify(plan),null])
}
export async function readPlan(sql,key){
 const [p]=await sql('SELECT * FROM tailoring_plans WHERE requestId=?',[key])
 return p?{...JSON.parse(p.snapshot),assigned:JSON.parse(p.assigned||'null')}:null
}
export async function confirmFabric(sql,order,b){
 const plan=await readPlan(sql,order.id)
 if(!plan)return
 const [actual]=await sql('SELECT * FROM fabric_sizes WHERE itemId=?'+lock,[order.itemId])
 if(actual&&!fits(plan.spec,actual))fail('선택한 원단으로 몸판을 재단할 수 없습니다.')
 const preferred=plan.piece
 const changed=preferred&&(!actual||['itemId','shade','fabric','quality','cmW','cmH'].some(k=>preferred[k]!==actual[k]))
 if((changed||!actual)&&!b.fabricConfirmed)fail('대체 원단 또는 미등록 치수의 실물 확인이 필요합니다.')
 await sql('UPDATE tailoring_plans SET assigned=? WHERE requestId=?',[JSON.stringify(actual||{manual:true}),order.id])
}
