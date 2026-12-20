import test from 'node:test'
import assert from 'node:assert/strict'
import {requestImage, MODEL, designPrompt,referenceBytes} from '../server/ai.mjs'
import {analyzeDesign,partLabel} from '../src/design-spec.mjs'
import {sketch} from '../src/sketch.js'
import {paletteFor,imageBrief,sketchPalette,designSummary,orderPalette,colors} from '../src/colors.mjs'

const auth = {id:'a'.repeat(32),token:'test-only-fake-key-for-local-test'}
const fail=(message,status)=>{throw Object.assign(new Error(message),{status})}

await test('FLUX 요청 형식과 JPEG 시안 반환',async()=>{
  const mock=async(url,options)=>{
    assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+auth.id+'/ai/run/'+MODEL)
    assert.equal(options.headers.Authorization,'Bearer '+auth.token)
    const payload=options.body
    assert.ok(payload instanceof FormData)
    assert.equal(payload.get('width'),'1024')
    assert.equal(payload.get('height'),'1024')
    assert.match(payload.get('prompt'),/denim/)
    assert.match(payload.get('prompt'),/tote bag/)
    assert.ok(!payload.get('prompt').includes(auth.token))
    return Response.json({success:true,result:{image:'/9j/AA=='}})
  }
  const result=await requestImage(auth,'토트백 · 블루 · 데님',fail,mock)
  assert.equal(result.image,'data:image/jpeg;base64,/9j/AA==')
})

await test('사용량 한도, 권한 및 빈 응답 처리',async()=>{
  for(const [status,pattern] of [[403,/권한/],[429,/한도/],[200,/반환하지/]]) {
    const mock=async()=>Response.json({success:false,errors:[{message:'not-for-client'}]},{status})
    await assert.rejects(requestImage(auth,'파우치',fail,mock),e=>pattern.test(e.message)&&!e.message.includes('not-for-client'))
  }
})
await test('이미지 형식 검증',async()=>{
  await assert.rejects(requestImage(auth,'파우치',fail,async()=>Response.json({result:{image:'ZmFrZQ=='}})),/올바른/)
})

await test('블랙 선택 후 빨강과 보라 입력 → 검정 몸판과 두 포인트 색상',()=>{
  for(const text of ['빨강과 보라색','빨간색 + 보라','레드와 퍼플','red and purple','빨강 보라 빨간색']){
    const palette=paletteFor(text,'블랙')
    assert.equal(palette.base.en,'black')
    assert.deepEqual(palette.accents.map(c=>c.en),['red','purple'])
    assert.equal(sketchPalette(palette)[0],'#20232c')
    for(const input of ['토트백 · 블랙 · '+text,imageBrief('토트백',text,palette)]){
      const request=designPrompt(input)
      assert.match(request,/MAIN BODY: black/)
      assert.match(request,/Other requested colors: red, purple/)
      assert.doesNotMatch(request,/equal large panels/)
    }
  }
})

const example={kind:'토트백',tone:'블루',material:'데님',width:35,height:40,description:'데님 조각을 이어 붙이고 앞에 큰 빨간색 주머니를 달아 주세요.'}
await test('위치와 크기, 빨간 주머니의 면 전체 및 패치워크를 우선 요청',()=>{
 const d=analyzeDesign(example)
 assert.equal(d.pattern,'patchwork')
 assert.equal(partLabel(d.pocket),'앞면 큰 레드 주머니')
 assert.equal(d.accents.length,0)
 assert.equal(d.referenceEligible,true)
 const p=designPrompt(example)
 assert.match(p,/MAIN BODY: blue denim/)
 assert.match(p,/35 cm wide and 40 cm high/)
 assert.match(p,/large red patch pocket on the visible front face/)
 assert.match(p,/red fabric from edge to edge, not merely colored seams/)
 assert.match(p,/visible sewn patchwork panels/)
 assert.ok(p.includes(example.description))
 assert.doesNotMatch(p,/85%|Small trim accents only/)
})
await test('복수 부위 색상 연결, 제외 요청, 후면 및 수량이 있는 복잡한 디자인',()=>{
 const parse=description=>analyzeDesign({...example,description})
 assert.deepEqual(parse('앞에 큰 주머니는 빨간색으로, 끈은 흰색으로').parts.map(partLabel),['앞면 큰 레드 주머니','화이트 손잡이·끈'])
 assert.deepEqual(parse('앞에 빨간색 주머니와 흰색 손잡이를 달아 주세요').parts.map(partLabel),['앞면 레드 주머니','화이트 손잡이·끈'])
 assert.deepEqual(parse('검정 주머니는 달지 말고 흰색 끈').parts.map(partLabel),['앞면 블랙 주머니 제외','화이트 손잡이·끈'])
 assert.equal(parse('주머니는 없애고 흰색 끈').pocket.negative,true)
 assert.equal(parse('앞에 주머니를 달고 빨간색 손잡이').pocket.color,null)
 assert.equal(parse('뒤에 큰 빨간색 주머니').referenceEligible,false)
 assert.equal(parse('작은 파란색 주머니 2개').referenceEligible,false)
 assert.match(designPrompt({...example,description:'주머니 없이 단색'}),/OMIT: patch pocket/)
})
await test('간편 시안에서 지정된 빨간 주머니를 실제 채우고 480px 참고 시안 생성',()=>{
 const oldDocument=globalThis.document,oldPath=globalThis.Path2D
 const fills=[]
 const ctx=new Proxy({}, {get(o,k){if(k==='fill')return p=>fills.push({d:p.d,color:o.fillStyle});return o[k]??(()=>{})},set(o,k,v){o[k]=v;return true}})
 const canvas={getContext:()=>ctx,toDataURL:(type)=>{assert.equal(type,'image/jpeg');assert.equal(canvas.width,480);assert.equal(canvas.height,480);return 'data:image/jpeg;base64,example'}}
 globalThis.document={createElement:()=>canvas};globalThis.Path2D=class{constructor(d){this.d=d}}
 try{
  const d=analyzeDesign(example)
  sketch(example.kind,example.description,d.palette,0,480,d)
  assert.ok(fills.some(x=>x.color==='#dc253d'&&x.d.startsWith('M238 395H562')))
 }finally{globalThis.document=oldDocument;globalThis.Path2D=oldPath}
})
await test('FLUX.2 멀티파트의 480px 구조 참고 JPEG 및 조건 전달, 잘못된 치수 차단',async()=>{
 // Minimal JPEG marker fixture; no real service request.
 const jpeg='data:image/jpeg;base64,'+Buffer.from('ffd8ffc0000b0801e001e001011100ffd9','hex').toString('base64')
 const result=await requestImage(auth,{...example,reference:jpeg},fail,async(url,opt)=>{
  assert.ok(url.endsWith('/'+MODEL));assert.ok(opt.body instanceof FormData)
  assert.match(opt.body.get('prompt'),/input image 0 as a construction and color placement guide/)
  assert.match(opt.body.get('prompt'),/large red patch pocket/)
  assert.equal(opt.body.get('input_image_0').type,'image/jpeg')
  assert.deepEqual(Buffer.from(await opt.body.get('input_image_0').arrayBuffer()),referenceBytes(jpeg,fail))
  return Response.json({result:{image:'/9j/AA=='}})
 })
 assert.equal(result.image,'data:image/jpeg;base64,/9j/AA==')
 assert.throws(()=>referenceBytes('data:image/jpeg;base64,'+Buffer.from('ffd8ffc0000b080200020001011100ffd9','hex').toString('base64'),fail),/512픽셀/)
 assert.throws(()=>referenceBytes('data:image/png;base64,AAAA',fail),/형식/)
})
await test('색상 미지정 시 기본값 사용, 명시적 색상·제외·부분색·긴 설명 처리',()=>{
  assert.equal(paletteFor('큰 주머니','블랙').base.en,'black')
  assert.equal(paletteFor('검정 말고 연보라색','블랙').conflict,true)
  assert.equal(paletteFor('검정 말고 연보라색','블랙').base.en,'black')
  assert.equal(paletteFor('연보라색과 네이비 블루','블랙').accents.length,2)
  assert.equal(paletteFor('빨간색과 레드','레드').accents.length,0)
  assert.equal(paletteFor('블랙 제외, 보라색','그린').accents[0].en,'purple')
  assert.doesNotMatch(designPrompt('파우치 · 블랙 · 빨강 바탕 보라색 주머니'),/equal large panels/)
  const text='빨강과 보라색'+'가'.repeat(473)
  assert.ok(imageBrief('벽걸이 수납함',text,paletteFor(text,'블랙')).length<=600)
})

await test('전체 기본 색상과 포인트가 고객 및 직원 주문에서 유지됨',()=>{
 for(const c of colors){
   for(const source of ['AI 생성','간편 시안','직접 첨부']){
     for(const text of ['빨강과 보라색','단색','파란 줄무늬와 흰색 끈']){
       const choice=paletteFor(text,c.label)
       const saved='['+source+'] '+designSummary('벽걸이 수납함',text,choice)+'\n추가 요청'
       const parsed=orderPalette(saved)
       assert.equal(parsed.base,c)
       assert.deepEqual(parsed.accents,choice.accents)
       assert.ok(!parsed.accents.includes(c))
     }
   }
 }
 assert.equal(orderPalette('이전 버전 주문서'),null)
})
