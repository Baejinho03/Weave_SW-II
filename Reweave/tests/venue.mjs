import test from 'node:test'
import assert from 'node:assert/strict'
import {recommend} from '../src/venue.mjs'
process.env.DB_DRIVER='sqlite'
process.env.SQLITE_FILE=':memory:'
process.env.SEED_DEMO='true'
process.env.CLOUDFLARE_ACCOUNT_ID=''
process.env.CLOUDFLARE_API_TOKEN=''
const {api,fail}=await import('../server/api.mjs')
const {requestVenue}=await import('../server/ai.mjs')
const {init,today,closeDb,transaction}=await import('../server/database.mjs')
const {authenticate}=await import('../server/accounts.mjs')
const guest=(path,b={})=>api(path,b,false)
const staff=(path,b={})=>api(path,b,true)
const stock=async()=> (await guest('home')).items.filter(x=>x.route==='event')
await init()
const all=await stock()
assert.equal(all.length,8)
// One remaining set per selected item makes concurrent sell-out deterministic.
const selected=all.slice(0,4)
await transaction(async sql=>{for(const x of selected)await sql('UPDATE items SET stock=1 WHERE id=?',[x.id])})
const items=(await stock()).filter(x=>selected.some(y=>x.id===y.id))
const products=items.map(({id,price})=>({id,price}))
const total=products.reduce((sum,p)=>sum+p.price,0)
const selectedStock=async()=> (await stock()).filter(x=>products.some(p=>p.id===x.id))
const image='data:image/jpeg;base64,/9j/AA=='
const body={occasion:'대학 축제',place:'실내',mood:'내추럴',tone:'블루',budget:total,products,image,customer:'검증',phone:'01012345678'}
const book=overrides=>guest('bookVenue',{...body,...overrides})
await test('재고와 예산을 적용한 행사 추천',()=>{
 assert.equal(items.length,4)
 assert.equal(recommend(items,body).length,4)
 assert.equal(recommend(items,{...body,budget:22000}).length,1)
 assert.deepEqual(recommend(items,{...body,budget:9999}),[])
 assert.deepEqual(recommend(items.map(x=>({...x,stock:0})),body),[])
})
await test('동의 및 참고 이미지 필수, 외부 요청 없이 합성용 multipart와 한도 오류 확인',async()=>{
 await assert.rejects(guest('styleVenue',body),/동의/)
 await assert.rejects(guest('styleVenue',{...body,consent:true}),/사진/)
 const frames=[image,image,image],auth={id:'test',token:'local'}
 const mock=async(url,opts)=>{
  assert.match(url,/flux-2-klein-4b$/)
  assert.equal(opts.body.get('width'),'1024')
  assert.equal(opts.body.get('height'),'576')
  for(let i=0;i<3;i++)assert.equal(opts.body.get('input_image_'+i).type,'image/jpeg')
  return Response.json({result:{image:image.split(',')[1]}})
 }
 assert.deepEqual(await requestVenue(auth,'test',frames,fail,mock,16/9),{image})
 await assert.rejects(requestVenue(auth,'test',[image,'invalid',image],fail,mock),/형식/)
 await assert.rejects(requestVenue(auth,'test',frames,fail,async()=>new Response('',{status:429})),{status:429})
})
await test('중복, 가격 변경, 사진 누락, 예산 초과, 다른 분류 거절',async()=>{
 const wrong=(await guest('home')).items.find(x=>x.route!=='event')
 for(const fields of [{products:[]},{products:[products[0],products[0]]},{products:[{...products[0],price:1}]},{image:''},{budget:total-1},{products:[wrong]}])await assert.rejects(book(fields))
 assert.equal((await selectedStock()).length,4)
})
await test('동시 주문은 한 건만 접수, 비공개 시안 조회 및 일괄 취소',async()=>{
 const submissions=await Promise.allSettled([book(),book()])
 assert.equal(submissions.filter(x=>x.status==='fulfilled').length,1)
 const order=submissions.find(x=>x.status==='fulfilled').value
 const info={...order,phone:body.phone}
 const result=await guest('lookup',info)
 assert.equal(result.total,total)
 assert.equal(result.venuePreview,image)
 await assert.rejects(guest('lookup',{...info,phone:'01011112222'}))
 await assert.rejects(guest('image',{id:result.photo}))
 assert.equal((await staff('image',{id:result.photo})).content,image)
 assert.equal((await selectedStock()).length,0)
 await guest('cancel',info)
 await assert.rejects(guest('cancel',info))
 assert.equal((await selectedStock()).length,4)
})
await test('일부 상품 품절 시 나머지 보존, 직원 거절 후 재고 복구',async()=>{
 const o=await book({products:products.slice(-1)})
 await assert.rejects(book(),{status:409})
 assert.equal((await selectedStock()).length,3)
 await staff('decline',{...o,reply:'일정 불가'})
 assert.equal((await selectedStock()).length,4)
})
await test('회원 전용 조회, 주문 확정·배송·완료 후 판매 재고 유지',async()=>{
 const member=await authenticate('signup',{kind:'personal',email:'venue@example.com',name:'검증',password:'example-123',phone:body.phone})
 const me=(path,b)=>api(path,b,false,member)
 const order=await me('bookVenue',body)
 await assert.rejects(guest('lookup',{...order,phone:body.phone}))
 assert.equal((await me('lookup',order)).venuePreview,image)
 const confirmed=await staff('advance',order)
 assert.equal(confirmed.stage,'주문 확정')
 await assert.rejects(me('cancel',confirmed))
 const shipping=await staff('advance',confirmed)
 assert.equal(shipping.stage,'배송 중')
 await staff('advance',shipping)
 assert.equal((await me('lookup',order)).stage,'완료')
 assert.equal((await me('lookup',order)).total,total)
 assert.equal((await selectedStock()).length,0)
})
await closeDb()
