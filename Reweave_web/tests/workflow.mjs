import assert from 'node:assert/strict'
import test from 'node:test'
process.env.DB_DRIVER='sqlite'
process.env.SQLITE_FILE=':memory:'
process.env.SEED_DEMO='false'
process.env.CLOUDFLARE_ACCOUNT_ID=''
process.env.CLOUDFLARE_API_TOKEN=''
const {init,today,closeDb}=await import('../server/database.mjs')
const {api}=await import('../server/api.mjs')
const {selected,grade}=await import('../model.mjs')
const staff=(name,b={})=>api(name,b,true)
const web=(name,b={})=>api(name,b,false)
const customer={customer:'테스트',phone:'01012345678'}
const sample={name:'의류',material:'면 95%',color:'파랑',spec:'세척 완료',stock:1,price:12500,checked:true,inspection:'가공 가능'}
const lookup=id=>web('lookup',{id,phone:customer.phone})
const advance=async(id,data={})=>staff('advance',{id,stage:(await lookup(id)).stage,...data})
const approve=id=>web('approve',{id,...customer,stage:'견적 제안'})
await init()
const bin=await staff('bin',{name:'대학',address:'정문',installed:today()})
const batch=await staff('batch',{binId:bin.id,day:today(),qty:12,weight:5})
const add=(source='상표 확인')=>staff('intake',{...sample,batchId:batch.id,source})
await test('비공개 운영 정보와 잘못된 데이터 차단',async()=>{
 await assert.rejects(web('manage'),/로그인/)
 await assert.rejects(web('generate',{prompt:'토트백'}),/Cloudflare/)
 await assert.rejects(staff('batch',{binId:bin.id,day:today(),qty:-1,weight:1}))
 assert.equal((await web('home')).items.length,0)
})
await test('PDF 사업 모델 6개와 원단 단품 등록 및 등급 분리',async()=>{
 for(const r of selected){
  const {id}=await add()
  await staff('inspect',{...sample,id,route:r,name:r==='denim'?'데님 라이너':r==='wool'?'재생 울':r,material:r==='wool'?'울':r==='denim'?'데님':sample.material})
 }
 assert.equal((await web('home')).items.length,7)
 assert.match(grade('denim','면 90%'),/90/)
 assert.equal(grade('denim','면 89%'),'일반 등급')
 assert.equal(grade('wool','울 추정'),'함량 미확인')
})
await test('미판독 후 직원 검수, 온전한 옷만 판매, 중복 주문 차단 및 취소 복원',async()=>{
 const {id}=await add('라벨 없음')
 await assert.rejects(staff('inspect',{...sample,id,route:'resale'}))
 await staff('camera',{id,success:false})
 await assert.rejects(staff('inspect',{...sample,id,route:'resale'}))
 await assert.rejects(staff('inspect',{...sample,id,route:'fabric'}))
 await staff('inspect',{...sample,id,route:'resale',inspection:'온전함'})
 const order=()=>web('order',{itemId:id,qty:1,...customer})
 const o=await order()
 await assert.rejects(order())
 await assert.rejects(web('lookup',{id:o.id,phone:'01098765432'}))
 await web('cancel',{...customer,...o})
 const again=await order()
 for(let i=0;i<3;i++)await advance(again.id)
 assert.equal((await lookup(again.id)).stage,'완료')
})
await test('제작 시안 비공개, 소재 이중 배정 차단, 고객 승인과 제작 완료',async()=>{
 const {id}=await add('라벨 없음')
 await staff('camera',{id,success:false})
 await staff('inspect',{...sample,id,route:'custom'})
 const request=()=>web('design',{...customer,title:'가방',details:'주머니 추가',image:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='})
 const a=await request(),b=await request()
 const imageId=(await lookup(a.id)).photo
 await assert.rejects(web('image',{id:imageId}))
 assert.ok((await staff('image',{id:imageId})).content)
 const quote={itemId:id,reply:'2주 소요',total:40000}
 await advance(a.id,quote)
 await assert.rejects(advance(b.id,quote))
 await assert.rejects(advance(a.id))
 await approve(a.id)
 for(let i=0;i<3;i++)await advance(a.id)
 assert.equal((await lookup(a.id)).stage,'완료')
})
await test('행사용 일반 판매는 날짜 입력 없이 주문하며 완료 후 재고를 복구하지 않음',async()=>{
 const item=(await web('home')).items.find(i=>i.route==='event')
 const o=await web('order',{...customer,itemId:item.id,qty:1})
 assert.equal((await lookup(o.id)).total,item.price)
 for(let i=0;i<3;i++)await advance(o.id)
 assert.equal((await lookup(o.id)).stage,'완료')
 assert.ok(!(await web('home')).items.some(i=>i.id===item.id))
})
await test('카메라 성공 후 선별 검수, 부적합 제외 및 입고 한도 검사',async()=>{
 const {id}=await add('라벨 없음')
 await assert.rejects(staff('camera',{id,success:true,material:'linen'}),/소재/)
 await staff('camera',{id,success:true,material:'데님 추정'})
 await staff('inspect',{...sample,id,route:'denim',name:'데님 라이너',material:'데님 추정'})
 for(let i=0;i<2;i++){const obj=await add();await staff('inspect',{...sample,...obj,route:'reject',inspection:'부적합'})}
 await assert.rejects(add(),/초과/)
 assert.ok(!(await web('home')).items.some(i=>i.route==='reject'))
})
await closeDb()
