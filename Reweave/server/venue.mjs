import {id,lock} from './database.mjs'
import {supportedMaterial} from '../materials.mjs'
import {fail,date,contact,str,num,saveImage} from './validation.mjs'
import {occasions,moods,swatches,settings,typeOfProduct} from '../src/venue.mjs'

export async function saleSelection(sql,b,booking=false){
 if(!Object.hasOwn(occasions,b.occasion)||!Object.hasOwn(moods,b.mood)||!Object.hasOwn(swatches,b.tone)||!settings.includes(b.place)||
  ![b.occasion,b.mood,b.tone].every(x=>typeof x==='string'))fail('행사 설정을 확인하세요.')
 const budget=num(b.budget,1000000000)
 if(!Array.isArray(b.products)||!b.products.length||b.products.length>4)fail('판매 상품을 1~4개 선택하세요.')
 const ids=b.products.map(row=>str(row?.id,20)).sort()
 if(new Set(ids).size!==ids.length)fail('중복 상품을 확인하세요.')
 const items=[]
 for(const key of ids){
  const [x]=await sql("SELECT id,name,color,price,stock,material FROM items WHERE id=? AND route='event'"+(booking?lock:''),[key])
  if(!x||!supportedMaterial(x.material)||x.stock<1)fail('판매 가능한 재고가 부족합니다. 재고를 새로고침하세요.',409)
  if(b.products.find(row=>row.id===key)?.price!==x.price)fail('단가가 달라졌습니다. 재고를 새로고침하세요.',409)
  items.push(x)
 }
 const total=items.reduce((s,x)=>s+x.price,0)
 if(total>budget)fail('선택한 상품이 예산을 초과했습니다.')
 return {items,total,budget}
}
export async function bookVenue(sql,b,memberId){
 const {items,total,budget}=await saleSelection(sql,b,true)
 const request=id(),photo=await saveImage(sql,b.image)
 if(!photo)fail('공간 시안이 필요합니다.')
 const details=[
  '공간 스타일링 · '+(b.ai===true?'AI 합성':'직접 배치'),
  [b.occasion,b.place,b.mood,b.tone].join(' · '),
  '희망 예산 '+budget.toLocaleString('ko-KR')+'원',
  ...items.map(x=>'• '+x.name+' 1세트 · '+x.price.toLocaleString('ko-KR')+'원'),
  '상품 구매 금액 합계 '+total.toLocaleString('ko-KR')+'원',str(b.notes,450,false)
 ].join('\n')
 await sql('INSERT INTO requests VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',[request,null,'event',b.occasion+' 행사용 구매 · '+items.length+'종',str(b.customer,60),contact(b.phone),details,photo,items.length,total,'접수','',Date.now()])
 for(const x of items){
  await sql('UPDATE items SET stock=stock-1 WHERE id=?',[x.id])
  await sql('INSERT INTO event_lines VALUES(?,?,?)',[request,x.id,x.price])
  if(memberId)await sql('DELETE FROM cart_lines WHERE memberId=? AND itemId=?',[memberId,x.id])
 }
 if(memberId)await sql('INSERT INTO request_members VALUES(?,?)',[request,memberId])
 return request
}
export async function releaseVenue(sql,request){
 for(const row of await sql('SELECT itemId FROM event_lines WHERE requestId=? ORDER BY itemId',[request])){
  await sql('UPDATE items SET stock=stock+1 WHERE id=?',[row.itemId])
 }
}
export function scenePrompt(b,items){
 const names={garland:'two strings of fabric pennant garlands',runner:'table runners laid flat on tabletops',banner:'three vertical hanging textile banners',backdrop:'a square patchwork photo backdrop',other:'a fabric event decoration'}
 return [
  'Realistically edit the actual venue in input_image_0. Keep identical framing, camera angle, walls, doors, windows, people, furniture and floor. Do not redesign the room.',
  'Use input_image_1 ONLY as placement, scale and color guide. Replace the flat overlays with physical reused textile decorations matching the reference product sheet in input_image_2. Retain plausible supports, accurate perspective, folds, fabric weave, occlusions, daylight and contact shadows. No letters, labels, logos, product boards or additional objects.',
  (b.place==='실내'?'Indoor ':'Outdoor ')+occasions[b.occasion]+', '+moods[b.mood]+' decor. Preferred palette '+swatches[b.tone].join(', ')+'.',
  'Include only these retail event products: '+items.map(x=>names[typeOfProduct(x.name)]+' ('+x.name+', material: '+x.material+')').join(', ')+'.'
 ].join(' ')
}
