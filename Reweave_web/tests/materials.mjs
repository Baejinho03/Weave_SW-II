import assert from 'node:assert/strict'
import test from 'node:test'
import {materials,materialClass} from '../materials.mjs'
process.env.DB_DRIVER='sqlite'
process.env.SQLITE_FILE=':memory:'
process.env.SEED_DEMO='false'
const {api}=await import('../server/api.mjs')
const {init,today,closeDb}=await import('../server/database.mjs')
const staff=(path,b={})=>api(path,b,true)
const web=(path,b={})=>api(path,b,false)
await init()
const bin=await staff('bin',{name:'시연 수거함',address:'테스트',installed:today()})
const batch=await staff('batch',{binId:bin.id,day:today(),qty:30,weight:10})
const base={batchId:batch.id,name:'분류 시연',color:'아이보리',spec:'검수 완료',checked:true,inspection:'가공 가능',stock:2,price:10000}
await test('카메라의 한글/영문 라벨 5개를 같은 분류로 정규화',async()=>{
 const english=['Cotton','Polyester','Denim','Wool','Silk']
 for(const [i,material] of materials.entries()){
  assert.equal(materialClass(english[i]),material)
  const item=await staff('intake',{...base,source:'라벨 없음'})
  await staff('camera',{...item,success:true,material:english[i]})
  await staff('inspect',{...base,...item,route:'fabric',material})
 }
 assert.deepEqual((await web('home')).items.map(x=>x.material).sort(),[...materials].sort())
})
await test('지원 외 소재를 라벨·카메라·상품 검수·맞춤 제작에서 거부',async()=>{
 for(const material of ['나일론','린넨','레이온','스판','면 98% 스판 2%','기타']){
  await assert.rejects(staff('intake',{...base,source:'상표 확인',material}),/소재/)
  const item=await staff('intake',{...base,source:'라벨 없음'})
  await assert.rejects(staff('camera',{...item,success:true,material}),/소재/)
  await staff('camera',{...item,success:false})
  await assert.rejects(staff('inspect',{...base,...item,route:'custom',material}),/소재/)
  await assert.rejects(web('match',{kind:'토트백',tone:'블루',material,width:35,height:40,level:'기본'}),/소재/)
 }
})
await test('판독 범위 외 의류를 판매하지 않고 제외할 수 있음',async()=>{
 const item=await staff('intake',{...base,source:'지원 대상 아님'})
 await assert.rejects(staff('inspect',{...base,...item,route:'custom',material:'면'}))
 await staff('inspect',{...base,...item,route:'reject',inspection:'부적합'})
 assert.ok(!(await web('home')).items.some(x=>x.id===item.id))
})
await test('구조화된 AI 디자인의 소재·치수·제품 및 참고 시안 전송 동의 검증',async()=>{
 const input={kind:'토트백',tone:'블루',material:'데님',description:'앞에 큰 빨간색 주머니',width:35,height:40}
 await assert.rejects(web('generate',{...input,material:'나일론'}),/소재/)
 await assert.rejects(web('generate',{...input,kind:'없는 제품'}),/제품/)
 await assert.rejects(web('generate',{...input,width:1000}),/수량/)
 await assert.rejects(web('generate',{...input,reference:'test'}),/동의/)
 await assert.rejects(web('generate',{...input,description:'뒤에 큰 빨간색 주머니',reference:'test',referenceConsent:true}),/설명만/)
})
await closeDb()
