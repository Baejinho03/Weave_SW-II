import {id,lock,today} from './database.mjs'
import {fail,str,num,date,contact} from './validation.mjs'
import {materials} from '../materials.mjs'
import {pickupSlots,pickupOpen} from '../pickup-model.mjs'

const query='SELECT p.*,b.day AS collectedDay,b.qty AS collectedQty,b.weight AS collectedWeight FROM home_pickups p LEFT JOIN batches b ON b.id=p.batchId'
function shaped(x){
 const {memberId,materialList,...data}=x
 return {...data,materials:JSON.parse(materialList)}
}
async function log(sql,pickupId,stage,message=''){
 const [previous]=await sql('SELECT MAX(stamp) AS stamp FROM pickup_history WHERE pickupId=?',[pickupId])
 const stamp=Math.max(Date.now(),Number(previous.stamp||0)+1)
 await sql('INSERT INTO pickup_history VALUES(?,?,?,?,?)',[id(),pickupId,stage,message,stamp])
}
function validSlot(value){
 if(!pickupSlots.includes(value))fail('방문 시간대를 선택해 주세요.')
 return value
}
function futureDate(value){
 const d=date(value)
 if(d<today())fail('오늘 이후의 방문일을 선택해 주세요.')
 return d
}
function materialSelection(values){
 if(!Array.isArray(values)||values.length>materials.length||values.some(x=>!materials.includes(x))||new Set(values).size!==values.length)
  fail('수거 소재는 면, 폴리에스터, 데님, 울, 실크만 선택할 수 있습니다.')
 return JSON.stringify(materials.filter(x=>values.includes(x)))
}
export async function listPickups(sql,staff,memberId){
 if(!staff&&!memberId)return []
 const rows=await sql(query+(staff?'':' WHERE p.memberId=?')+' ORDER BY p.created DESC',staff?[]:[memberId])
 return rows.map(shaped)
}
export async function createPickup(sql,b,memberId){
 if(b.consent!==true)fail('방문 수거를 위한 연락처·주소 이용에 동의해 주세요.')
 const key=id(),now=Date.now()
 await sql('INSERT INTO home_pickups(id,memberId,customer,phone,address,addressDetail,preferredDay,preferredSlot,estimatedQty,materialList,notes,stage,confirmedDay,confirmedSlot,reply,batchId,created,updated) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[
  key,memberId||null,str(b.customer,60),contact(b.phone),str(b.address,180),str(b.addressDetail,100,false),
  futureDate(b.preferredDay),validSlot(b.preferredSlot),num(b.estimatedQty,10000),materialSelection(b.materials??[]),
  str(b.notes,500,false),'접수','','','',null,now,now
 ])
 await log(sql,key,'접수','방문 수거 신청을 접수했습니다.')
 return {id:key,stage:'접수'}
}
async function authorized(sql,b,memberId,staff,write=false){
 const key=str(b.id,20)
 // Lock only the base table; outer joins with nullable batch references are not
 // needed for mutation authorization.
 const [x]=await sql('SELECT * FROM home_pickups WHERE id=?'+(write?lock:''),[key])
 if(!x)fail('접수번호와 신청 정보를 확인하세요.',404)
 if(!staff){
  const owns=x.memberId?x.memberId===memberId:typeof b.phone==='string'&&x.phone===b.phone.replace(/[- ]/g,'')
  if(!owns)fail('접수번호와 연락처 또는 로그인 계정을 확인하세요.',404)
 }
 return x
}
export async function readPickup(sql,b,memberId,staff){
 const x=await authorized(sql,b,memberId,staff)
 const [row]=await sql(query+' WHERE p.id=?',[x.id])
 return {...shaped(row),history:await sql('SELECT stage,message,stamp FROM pickup_history WHERE pickupId=? ORDER BY stamp,id',[x.id])}
}
export async function changePickup(sql,b,memberId,staff,action){
 const x=await authorized(sql,b,memberId,staff,true)
 if(!pickupOpen(x.stage)||b.stage!==x.stage)fail('이미 처리되었거나 상태가 바뀌었습니다. 새로고침해 주세요.',409)
 const now=Date.now()
 if(action==='cancel'){
  const reason=staff?str(b.reply,500):'고객 요청으로 취소되었습니다.'
  await sql("UPDATE home_pickups SET stage='취소',reply=?,updated=? WHERE id=?",[reason,now,x.id])
  await log(sql,x.id,'취소',reason)
  return {id:x.id,stage:'취소'}
 }
 if(!staff)fail('직원 로그인이 필요합니다.',401)
 if(action==='schedule'){
  const d=futureDate(b.confirmedDay),slot=validSlot(b.confirmedSlot),reply=str(b.reply,500,false)
  await sql("UPDATE home_pickups SET stage='방문 확정',confirmedDay=?,confirmedSlot=?,reply=?,updated=? WHERE id=?",[d,slot,reply,now,x.id])
  await log(sql,x.id,'방문 확정',d+' · '+slot+(reply?' · '+reply:''))
  return {id:x.id,stage:'방문 확정'}
 }
 if(action==='complete'){
  if(x.stage!=='방문 확정'||x.batchId)fail('확정된 방문만 수거 기록을 등록할 수 있습니다.',409)
  const collectedDay=date(b.collectedDay)
  if(collectedDay>today()||collectedDay<x.confirmedDay)fail('수거일은 확정 방문일 이후부터 오늘까지 입력하세요.')
  const qty=num(b.collectedQty,10000),weight=Number(b.collectedWeight)
  if(!Number.isFinite(weight)||weight<=0||weight>10000||Math.round(weight*100)/100!==weight)
   fail('실제 수거 무게를 kg 단위(소수 둘째 자리까지)로 확인해 주세요.')
  if(b.checked!==true)fail('방문 수거와 실물 계량을 확인해 주세요.')
  const batchId=id(),reply=str(b.reply,500,false)
  // A household pickup is a collection batch, not a physical collection bin.
  // Its source can be traced via home_pickups.batchId.
  await sql('INSERT INTO batches VALUES(?,?,?,?,?)',[batchId,null,collectedDay,qty,weight])
  await sql("UPDATE home_pickups SET stage='수거 완료',batchId=?,reply=?,updated=? WHERE id=?",[batchId,reply,now,x.id])
  await log(sql,x.id,'수거 완료',collectedDay+' · '+qty+'벌 · '+weight+'kg'+(reply?' · '+reply:''))
  return {id:x.id,stage:'수거 완료',batchId}
 }
 fail('없는 요청입니다.',404)
}
