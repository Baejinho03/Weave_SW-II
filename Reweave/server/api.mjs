import {fabricPolicy,fabricQuote,remnants} from '../fabric-pricing.mjs'
import {transaction,id,today,lock,isMysql} from './database.mjs'
import {selected,routes,pipeline} from '../model.mjs'
import {supportedMaterial} from '../materials.mjs'
import {bookVenue,releaseVenue,saleSelection,scenePrompt} from './venue.mjs'
import {generate,configured} from './ai.mjs'
import {colors} from '../src/colors.mjs'
import {productNames,analyzeDesign} from '../src/design-spec.mjs'

import {measure,suggest,savePlan,readPlan,confirmFabric} from './tailoring.mjs'
import {account,memberAction,memberPaths} from './accounts.mjs'
import {fail,str,date,num,contact,saveImage,classify} from './validation.mjs'
import {createPickup,readPickup,changePickup,listPickups} from './pickups.mjs'
export {fail}
async function history(sql,code,stage){
 await sql('INSERT INTO history VALUES(?,?,?,?)',[id(),code,stage,Date.now()])
 return {id:code,stage}
}
async function reserve(sql,key,qty,custom=false){
 const [item]=await sql('SELECT * FROM items WHERE id=?'+lock,[key])
 if(!item||!supportedMaterial(item.material)||item.stock<qty||(custom?item.route!=='custom':![...selected,'resale'].includes(item.route)))fail('배정할 수 없는 재고입니다. 새로고침해 주세요.',409)
 await sql('UPDATE items SET stock=stock-? WHERE id=?',[qty,key])
 return item
}
const publicPaths=['styleVenue','bookVenue','match','home','order','design','lookup','approve','cancel','image','generate','pickupCreate','pickupLookup','pickupCancel']
export async function api(path,b,staff,memberId=null){
 if(memberPaths.includes(path)){
  if(!memberId)fail('회원 로그인이 필요합니다.',401)
  return transaction(sql=>memberAction(sql,path,b,memberId))
 }
 if(!staff&&!publicPaths.includes(path))fail('직원 로그인이 필요합니다.',401)
 if(path==='styleVenue'){
  if(b.consent!==true)fail('이미지 전송 동의가 필요합니다.')
  const {items}=await transaction(sql=>saleSelection(sql,b))
  if(!Array.isArray(b.frames)||b.frames.length!==3)fail('사진 3장이 필요합니다.')
  return generate(scenePrompt(b,items),fail,b.frames,b.ratio)
 }
 if(path==='generate'){
  if(b.kind!==undefined){
   const kind=str(b.kind,30),tone=str(b.tone,30),description=str(b.description,480)
   if(!Object.hasOwn(productNames,kind)||!colors.some(c=>c.label===tone))fail('제품과 기본 색상을 확인하세요.')
   const material=b.material==null||b.material==='무관'?'무관':classify(b.material)
   const input={kind,tone,description,material,width:num(b.width,200,5),height:num(b.height,200,5)}
   if(b.reference!=null){
    if(!analyzeDesign(input).referenceEligible)fail('해당 디자인은 참고 시안 대신 설명만 사용해 주세요.')
    if(b.referenceConsent!==true)fail('참고 시안 전송에 동의해 주세요.')
    input.reference=b.reference
   }
   return generate(input,fail)
  }
  const brief=str(b.prompt,600)
  const material=b.material==null||b.material==='무관'?'':classify(b.material)
  return generate(brief+(material?' · Main textile material: '+material:''),fail)
 }
 return transaction(async sql=>{
  if(path==='pickupCreate')return createPickup(sql,b,memberId)
  if(path==='pickupLookup')return readPickup(sql,b,memberId,staff)
  if(path==='pickupCancel')return changePickup(sql,b,memberId,staff,'cancel')
  if(path==='pickupSchedule')return changePickup(sql,b,memberId,staff,'schedule')
  if(path==='pickupComplete')return changePickup(sql,b,memberId,staff,'complete')
  if(path==='bookVenue')return history(sql,await bookVenue(sql,b,memberId),'접수')
  if(path==='match')return suggest(sql,b)
  if(path==='measure')return measure(sql,str(b.id,20),b)
  if(path==='home'||path==='manage'){
   const admin=path==='manage'
   const data={
    staff,member:memberId?await account(sql,memberId):null,ai:configured(),
    demo:(await sql("SELECT val FROM settings WHERE k='seeded'"))[0].val==='demo',
    bins:await sql('SELECT * FROM bins '+(admin?'':'WHERE active=1 ')+'ORDER BY installed DESC,name'),
    items:await sql(admin?'SELECT i.*,f.cmW,f.cmH,f.shade,f.fabric,f.quality FROM items i LEFT JOIN fabric_sizes f ON f.itemId=i.id ORDER BY i.created DESC':"SELECT id,name,route,price,stock,material,color,spec,photo,brand,created FROM items WHERE stock>0 AND route NOT IN ('pending','camera','custom','reject') ORDER BY created DESC")
   }
   if(admin||memberId)data.pickups=await listPickups(sql,admin,memberId)
   const specs=new Map((await sql('SELECT * FROM fabric_specs')).map(f=>[f.itemId,f]))
   for(const list of [data.items,data.member?.favorites,data.member?.cart,data.member?.orders]){
    for(const item of list||[])item.sale=specs.get(item.itemId||item.id)||null
   }
   if(!admin)data.items=data.items.filter(i=>supportedMaterial(i.material)&&(i.sale?.mode!=='weight'||i.stock>=fabricPolicy.minWeightUnits))
   if(admin)Object.assign(data,{db:isMysql?'MySQL':'SQLite',batches:await sql('SELECT * FROM batches ORDER BY day DESC,id DESC'),orders:await sql("SELECT r.*,c.amount AS cost,h.completed,m.kind AS memberKind FROM requests r LEFT JOIN order_costs c ON c.requestId=r.id LEFT JOIN (SELECT requestId,MAX(stamp) AS completed FROM history WHERE stage='완료' GROUP BY requestId) h ON h.requestId=r.id LEFT JOIN request_members rm ON rm.requestId=r.id LEFT JOIN members m ON m.id=rm.memberId ORDER BY r.created DESC")})
   if(admin){
    const plans=new Map((await sql('SELECT * FROM tailoring_plans')).map(p=>[p.requestId,{...JSON.parse(p.snapshot),assigned:JSON.parse(p.assigned||'null')}]))
    for(const o of data.orders){o.plan=plans.get(o.id);o.sale=specs.get(o.itemId)||null}
   }
   return data
  }
  if(path==='image'){
   const key=str(b.id,20)
   const [draft]=await sql('SELECT memberId FROM saved_designs WHERE photo=?',[key])
   if(draft?draft.memberId!==memberId:!staff){
    const visible=!draft&&(await sql("SELECT id FROM items WHERE photo=? AND route NOT IN ('pending','camera','custom','reject')",[key])).length
    const ownOrder=!draft&&memberId&&(await sql('SELECT r.id FROM requests r JOIN request_members m ON m.requestId=r.id WHERE r.photo=? AND m.memberId=?',[key,memberId])).length
    if(!visible&&!ownOrder)fail('비공개 이미지입니다.',403)
   }
   const [image]=await sql('SELECT content FROM images WHERE id=?',[key])
   if(!image)fail('이미지를 찾을 수 없습니다.',404)
   return image
  }
  if(path==='bin'){
   const key=b.id||id()
   const values=[str(b.name,90),str(b.address,180),date(b.installed),b.planned?date(b.planned):'',b.active===false?0:1,key]
   if(values[2]>today()||(values[3]&&values[3]<values[2]))fail('설치일과 수거 예정일을 확인하세요.')
   if(b.id)await sql('UPDATE bins SET name=?,address=?,installed=?,planned=?,active=? WHERE id=?',values)
   else await sql('INSERT INTO bins(name,address,installed,planned,active,id) VALUES(?,?,?,?,?,?)',values)
   return {id:key}
  }
  if(path==='batch'){
   const key=id(),[bin]=await sql('SELECT * FROM bins WHERE id=? AND active=1'+lock,[str(b.binId,20)])
   if(!bin||date(b.day)>today()||b.day<bin.installed||!(Number(b.weight)>0&&Number(b.weight)<=10000))fail('운영 중인 수거함, 수거일, 무게를 확인하세요.')
   await sql('INSERT INTO batches VALUES(?,?,?,?,?)',[key,bin.id,b.day,num(b.qty,10000),Number(b.weight)])
   if(bin.planned&&bin.planned<=b.day)await sql("UPDATE bins SET planned='' WHERE id=?",[bin.id])
   return {id:key}
  }
  if(path==='intake'){
   const key=id(),[batch]=await sql('SELECT * FROM batches WHERE id=?'+lock,[str(b.batchId,20)])
   if(!batch||(await sql('SELECT id FROM items WHERE batchId=?',[batch.id])).length>=batch.qty)fail('해당 수거분의 등록 가능 수량을 초과했습니다.')
   const tagged=b.source==='상표 확인', outside=b.source==='지원 대상 아님'
   await sql('INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[key,batch.id,str(b.name),tagged?'상표 확인':outside?'지원 외 소재':'라벨 없음',tagged?str(b.brand,100,false):'',tagged?classify(b.material):'',str(b.color,80),str(b.spec,300,false),'대기',tagged?'selected':outside?'pending':'camera',0,0,await saveImage(sql,b.image),Date.now()])
   return {id:key}
  }
  if(path==='camera'){
   const [item]=await sql("SELECT * FROM items WHERE id=? AND route='camera'"+lock,[str(b.id,20)])
   if(!item)fail('카메라 결과 대기 상태가 아닙니다.')
   const ok=b.success===true
   await sql('UPDATE items SET source=?,material=?,route=? WHERE id=?',[ok?'카메라 선별':'카메라 미판독',ok?classify(b.material):'',ok?'selected':'pending',item.id])
   return {id:item.id}
  }
  if(path==='inspect'){
   const [item]=await sql('SELECT * FROM items WHERE id=?'+lock,[str(b.id,20)])
   if(!item||!['selected','pending'].includes(item.route))fail('검수 대기 중인 의류만 처리할 수 있습니다.')
   const r=b.route
   if(!(item.source==='지원 외 소재'?['reject']:item.route==='pending'?['resale','custom','reject']:[...selected,'reject']).includes(r))fail('선별 결과와 활용처가 맞지 않습니다.')
   const state=r==='reject'?'부적합':r==='resale'?'온전함':'가공 가능'
   if(!b.checked||b.inspection!==state)fail('직원이 실물 상태를 확인해 주세요.')
   const [remnant]=await sql('SELECT * FROM fabric_remnant_stock WHERE itemId=?',[item.id])
   if(remnant&&r==='fabric'){
    const [f]=await sql('SELECT * FROM fabric_specs WHERE itemId=?',[item.id])
    await sql('UPDATE fabric_specs SET width=?,height=? WHERE itemId=?',[num(b.width,f.width,10),num(b.height,f.height,10),item.id])
   }
   if(remnant&&r!=='reject'&&(r!=='fabric'||num(b.stock,remnant.qty)<1))fail('잔여 원단은 검수 후 원단으로 등록하세요.')
   const listed=r!=='custom'&&r!=='reject'
   const photo=(await saveImage(sql,b.image))||item.photo
   const material=r==='reject'?'':classify(b.material)
   if(r==='denim'&&material!=='데님')fail('소재 분류에서 데님을 선택하세요.')
   if(r==='wool'&&material!=='울')fail('소재 분류에서 울을 선택하세요.')
   await sql('UPDATE items SET route=?,inspection=?,name=?,material=?,spec=?,stock=?,price=?,photo=? WHERE id=?',
    [r,state,str(b.name),material,str(b.spec,300),r==='reject'?0:['resale','custom'].includes(r)?1:num(b.stock,10000),listed?num(b.price):0,photo,item.id])
   if(r==='custom'&&(b.cmW||b.cmH))await measure(sql,item.id,b)
   return {id:item.id}
  }
  if(path==='order'||path==='design'){
   const custom=path==='design',key=id(),qty=custom?1:num(b.qty,10000)
   const item=custom?null:await reserve(sql,str(b.itemId,20),qty)
   const photo=custom?await saveImage(sql,b.image):''
   if(custom&&!photo)fail('시안 이미지를 추가하세요.')
   const r=item?.route||'custom'
   let details=str(b.details,1000,custom||r==='life')
   let total=(item?.price||0)*qty
   if(item&&b.unitPrice!=null&&Number(b.unitPrice)!==item.price)fail('상품 단가가 변경됐습니다. 새로고침 후 다시 확인하세요.',409)
   if(item?.route==='fabric'){
    const [f]=await sql('SELECT * FROM fabric_specs WHERE itemId=?',[item.id])
    if(f?.mode==='size'){
     const w=num(b.width,f.width,fabricPolicy.minSize),h=num(b.height,f.height,fabricPolicy.minSize)
     total=fabricQuote(item.price,f.mode,qty,w,h).total
     await sql('INSERT INTO fabric_cuts VALUES(?,?,?,?,?)',[key,w,h,f.width,f.height])
     details=`재단 ${w} × ${h} cm / ${qty}장 (장별 원단 배정)\n`+details
    }else if(f?.mode==='weight'){
     if(qty<fabricPolicy.minWeightUnits)fail('중량 주문은 최소 500g입니다.')
     total=fabricQuote(item.price,f.mode,qty).total
     details=`중량 ${qty*100}g (여러 조각)\n`+details
    }
   }
   await sql('INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',[key,item?.id||null,r,item?.name||str(b.title),str(b.customer,60),contact(b.phone),details,photo,qty,total,'접수','',Date.now()])
   if(custom&&b.spec)await savePlan(sql,key,b)
   if(memberId){
    await sql('INSERT INTO request_members VALUES(?,?)',[key,memberId])
    if(item)await sql('DELETE FROM cart_lines WHERE memberId=? AND itemId=?',[memberId,item.id])
   }
   return history(sql,key,'접수')
  }
  if(path==='cost'){
   const [o]=await sql("SELECT id FROM requests WHERE id=? AND stage='완료'"+lock,[str(b.id,20)])
   if(!o||b.cost==null||String(b.cost).trim()==='')fail('완료 주문과 직접비를 확인하세요.')
   const amount=num(b.cost,1000000000000,0)
   await sql('DELETE FROM order_costs WHERE requestId=?',[o.id])
   await sql('INSERT INTO order_costs VALUES(?,?)',[o.id,amount])
   return {id:o.id}
  }
  if(['lookup','approve','cancel','advance','decline'].includes(path)){
   const [o]=await sql('SELECT * FROM requests WHERE id=?'+lock,[str(b.id,20)])
   if(!o)fail('접수번호와 연락처를 확인하세요.',404)
   if(!['advance','decline'].includes(path)){
    const [owner]=await sql('SELECT memberId FROM request_members WHERE requestId=?',[o.id])
    if(owner?owner.memberId!==memberId:o.phone!==contact(b.phone))fail('접수번호와 연락처 또는 로그인 계정을 확인하세요.',404)
   }
   if(path==='lookup')return {...o,venuePreview:o.route==='event'&&o.photo?(await sql('SELECT content FROM images WHERE id=?',[o.photo]))[0]?.content:undefined,sale:o.route==='fabric'?(await sql('SELECT * FROM fabric_specs WHERE itemId=?',[o.itemId]))[0]:null,plan:await readPlan(sql,o.id),phone:undefined,customer:undefined,history:await sql('SELECT stage,stamp FROM history WHERE requestId=? ORDER BY stamp',[o.id])}
   const steps=pipeline(o.route),index=steps.indexOf(o.stage)
   let stage=steps[index+1]
   if(index<0||!stage||b.stage!==o.stage)fail('이미 처리된 주문입니다. 다시 조회하세요.',409)
   if(path==='cancel'||path==='decline'){
    if(!['접수','견적 제안'].includes(o.stage))fail('확정 이후에는 담당자에게 문의하세요.')
    stage='취소'
    if(path==='decline')o.reply=str(b.reply,500)
   }else{
    if((path==='approve')!==(o.stage==='견적 제안'))fail('고객이 견적을 승인해야 합니다.')
    if(stage==='견적 제안'){
     o.total=num(b.total,1000000000)
     o.reply=str(b.reply,500)
     if(o.route==='custom'){
      o.itemId=(await reserve(sql,str(b.itemId,20),1,true)).id
      await confirmFabric(sql,o,b)
     }
    }
   }
   if(o.itemId&&stage==='배송 중'&&o.route==='fabric'){
    const [cut]=await sql('SELECT * FROM fabric_cuts WHERE requestId=?',[o.id])
    if(cut){
     const [item]=await sql('SELECT * FROM items WHERE id=?',[o.itemId])
     const [f]=await sql('SELECT * FROM fabric_specs WHERE itemId=?',[o.itemId])
     for(const [w,h] of remnants(cut.originalWidth,cut.originalHeight,cut.width,cut.height)){
      const key=id();await sql('INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[key,null,item.name.slice(0,90)+' 잔여','재단 잔여',item.brand,item.material,item.color,`${w} × ${h} cm / 잔여 원단 (실측 확인 필요)`,'대기','selected',0,0,item.photo,Date.now()])
      await sql('INSERT INTO fabric_specs VALUES(?,?,?,?,?)',[key,'size',w,h,f.family])
      await sql('INSERT INTO fabric_remnant_stock VALUES(?,?)',[key,o.qty])
     }
    }
   }
   if(!o.itemId&&o.route==='event'&&stage==='취소')await releaseVenue(sql,o.id)
   if(o.itemId&&stage==='취소')await sql('UPDATE items SET stock=stock+? WHERE id=?',[o.qty,o.itemId])
   await sql('UPDATE requests SET stage=?,itemId=?,reply=?,total=? WHERE id=?',[stage,o.itemId,o.reply,o.total,o.id])
   return history(sql,o.id,stage)
  }
  fail('없는 요청입니다.',404)
 })
}
