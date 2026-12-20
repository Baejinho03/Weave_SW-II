import assert from 'node:assert/strict'
import test from 'node:test'
import {lineTotal,quantityLabel,startPrice} from '../fabric-pricing.mjs'
import {routes} from '../model.mjs'
import {materials} from '../materials.mjs'
process.env.DB_DRIVER='sqlite'
process.env.SQLITE_FILE=':memory:'
process.env.SEED_DEMO='true'
const {api}=await import('../server/api.mjs')
const {init,closeDb,transaction}=await import('../server/database.mjs')
const {authenticate}=await import('../server/accounts.mjs')
const web=(path,b={})=>api(path,b,false)
const staff=(path,b={})=>api(path,b,true)
const contact={phone:'01012345678',customer:'시연 고객'}
await init()
const {items}=await web('home')
const size=items.find(x=>x.sale?.mode==='size')
const weight=items.find(x=>x.sale?.mode==='weight')
const kg=items.find(x=>x.route==='fiber')
const one=items.find(x=>x.photo==='s0')
await test('여섯 분류, 5개 소재, 상품별 단가·이미지, 시연 DB 초기화와 재시작 중복 방지',async()=>{
 const categories={}
 for(const x of items){
  const category=routes[x.route][1]
  categories[category]=(categories[category]||0)+1
  assert.ok(Number.isInteger(x.price)&&x.price>0&&materials.includes(x.material))
  assert.ok(x.photo,`${x.name}: image required`)
  if(!/^s[0-5]$/.test(x.photo)){
   const {content}=await web('image',{id:x.photo})
   assert.match(content,/^data:image\/png;base64,/)
   assert.equal(Buffer.from(content.split(',')[1],'base64').subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  }
 }
 assert.deepEqual(categories,{'원단':46,'중고 의류':6,'생활용품':8,'원단 키트':6,'행사용 판매':8,'기업 공급':7})
 assert.equal(new Set(items.map(x=>x.name)).size,81)
 assert.deepEqual([...new Set(items.map(x=>x.material))].sort(),[...materials].sort())
 assert.deepEqual([...new Set(items.filter(x=>x.sale).map(x=>x.sale.family))].sort(),[...materials].sort())
 assert.equal(one.price,3500)
 assert.equal(startPrice(size),3000)
 await init()
 assert.equal((await web('home')).items.length,81)
 assert.equal((await staff('manage')).batches.length,1)
})
await test('2.5 시연 DB의 누락 사진만 보완하고 기존 사진·가격·재고를 보존',async()=>{
 const newRows=items.filter(x=>['실크 스카프','실크 헤어 스크런치','실크 조각 원단 키트','폴리에스터 데코 리본 세트','울 펠트 컵받침','데님 패치워크 행사 가랜드','울 펠트 행사 배너','실크 장식 테이블 러너','실크 재생 섬유 원료'].includes(x.name)||/^재생 실크 (평직|새틴|쉬폰)( 자투리)?$/.test(x.name))
 assert.equal(newRows.length,15)
 assert.equal(new Set(newRows.map(x=>x.photo)).size,12)
 const preserved=newRows[0],missing=newRows.slice(1),edited=missing[0]
 await transaction(async sql=>{
  await sql("DELETE FROM settings WHERE k='market_photos_26'")
  for(const [i,x] of missing.entries())await sql('UPDATE items SET photo=? WHERE id=?',[i%2?'':null,x.id])
  await sql('UPDATE items SET price=?,stock=? WHERE id=?',[12345,9,edited.id])
 })
 await init()
 const after=(await web('home')).items
 assert.equal(after.length,81)
 assert.equal(after.find(x=>x.id===preserved.id).photo,preserved.photo)
 for(const x of missing){
  const p=after.find(y=>y.id===x.id)
  assert.ok(p.photo&&p.photo!==x.photo)
  assert.match((await web('image',{id:p.photo})).content,/^data:image\/png;base64,/)
  assert.equal(p.price,x===edited?12345:x.price)
  assert.equal(p.stock,x===edited?9:x.stock)
 }
 const count=await transaction(sql=>sql('SELECT COUNT(*) AS n FROM images'))
 await init()
 assert.deepEqual(await transaction(sql=>sql('SELECT COUNT(*) AS n FROM images')),count)
 assert.deepEqual((await web('home')).items.map(x=>x.photo),after.map(x=>x.photo))
 // Restore changed commercial fields for the subsequent ordering tests.
 await transaction(sql=>sql('UPDATE items SET price=?,stock=? WHERE id=?',[edited.price,edited.stock,edited.id]))
})
await test('가로·세로와 재단비, 중량 최소 주문, 장바구니 합계가 서버 주문액과 일치',async()=>{
 const member=await authenticate('signup',{name:'시연',email:'catalog@example.org',phone:contact.phone,password:'demo12345',kind:'personal'})
 const my=(path,b={})=>api(path,b,false,member)
 await assert.rejects(my('cart',{id:weight.id,qty:4}))
 await assert.rejects(my('cart',{id:size.id,qty:1,width:999,height:10}))
 for(const [x,qty] of [[size,3],[weight,7],[kg,2]]){
  const opts={width:50,height:60,qty}
  await my('cart',{id:x.id,...opts})
  const [row]=(await my('home')).member.cart
  const o=await my('order',{itemId:x.id,...opts,...contact})
  const saved=await my('lookup',o)
  assert.equal(saved.total,lineTotal(row))
  if(x===weight)assert.equal(quantityLabel(saved,saved.qty),'700g')
  if(x===size)assert.equal(saved.total,(Math.ceil(x.price*0.3)+500)*3)
  if(x===kg)assert.equal(saved.total,2*x.price)
  assert.equal((await my('home')).member.cart.length,0)
  await my('cancel',o)
 }
})
await test('주문 조건과 단가 검증, 재단 후 남은 원단 검수',async()=>{
 await assert.rejects(web('order',{...contact,itemId:weight.id,qty:4}))
 await assert.rejects(web('order',{...contact,itemId:size.id,qty:1,width:200,height:10}))
 await assert.rejects(web('order',{...contact,itemId:one.id,qty:1,unitPrice:9800}))
 const o=await web('order',{...contact,itemId:size.id,qty:1,width:25,height:35})
 assert.equal((await web('lookup',{...contact,...o})).total,3000)
 for(const stage of ['접수','주문 확정'])await staff('advance',{id:o.id,stage})
 const scraps=(await staff('manage')).items.filter(x=>x.source==='재단 잔여')
 assert.equal(scraps.length,2)
 assert.ok(scraps.every(x=>x.route==='selected'&&x.stock===0&&x.sale.mode==='size'))
})
await test('재시작 시 기존 주문액·품절·사용자 지정가 보존',async()=>{
 const o=await web('order',{...contact,itemId:one.id,qty:1})
 await transaction(sql=>sql('UPDATE items SET price=5100 WHERE id=?',[one.id]))
 await init()
 assert.ok(!(await web('home')).items.find(x=>x.id===one.id))
 assert.equal((await web('lookup',{...contact,...o})).total,3500)
 await web('cancel',{...contact,...o})
 assert.equal((await web('home')).items.find(x=>x.id===one.id).price,5100)
})
await closeDb()
