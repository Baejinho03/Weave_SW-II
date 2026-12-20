import {materialClass,supportedMaterial} from '../materials.mjs'
export async function migrate24(sql){
 if((await sql("SELECT k FROM settings WHERE k='materials_24'")).length)return
 const completed=['완료','취소']
 // Do not reinterpret an existing open rental agreement as a sale. Keep it
 // separately marked for staff review; historical records remain unchanged.
 for(const o of await sql("SELECT id,stage FROM requests WHERE route='event'")){
  if(!completed.includes(o.stage))await sql("UPDATE requests SET stage='기존 계약 확인' WHERE id=?",[o.id])
 }
 for(const x of await sql('SELECT * FROM items')){
  const f=(await sql('SELECT family FROM fabric_specs WHERE itemId=?',[x.id]))[0]
  let mat=materialClass(x.material)
  // Known, supported fabric family from the original catalogue.
  if(f&&supportedMaterial(f.family)&&x.source==='마켓 시연')mat=f.family
  // Existing demonstration data is not an actual composition test.
  if(x.source==='마켓 시연'||(x.batchId==='LOT-01'&&/^s[0-5]$/.test(x.photo))){
   if(/데님/.test(x.name))mat='데님'
   if(/울/.test(x.name)&&!mat)mat='울'
   if(x.name==='빈티지 코튼 워크 재킷'||x.name==='베이지 코튼 팬츠')mat='면'
  }
  if(mat&&(!f||supportedMaterial(f.family))){
   const offer={
    '가든 패브릭 가랜드':[10000,22000],
    '패치워크 포토존 배경천':[25000,48000],
    '재생 원단 테이블 러너':[16000,32000],
    '패브릭 행사 배너 세트':[24000,42000]
   }[x.name]
   if(x.route==='event'&&offer&&x.price===offer[0]&&(x.source==='마켓 시연'||x.photo==='s5'))
    await sql('UPDATE items SET price=? WHERE id=?',[offer[1],x.id])
   const spec=x.route==='event'?x.spec.split(' · ')[0]+' · 제품 판매':x.spec
   await sql('UPDATE items SET material=?,spec=? WHERE id=?',[mat,spec,x.id])
   if(x.route==='custom')await sql('UPDATE fabric_sizes SET fabric=? WHERE itemId=?',[mat,x.id])
  }else if(!['camera','pending','reject'].includes(x.route)){
   // Preserve the collection and order references, but remove it from sale.
   // Staff can classify it again, or exclude it, after physical inspection.
   await sql("UPDATE items SET route='pending',material='',stock=0,price=0,inspection='대기' WHERE id=?",[x.id])
   await sql('DELETE FROM fabric_sizes WHERE itemId=?',[x.id])
   await sql('DELETE FROM fabric_specs WHERE itemId=?',[x.id])
   await sql('DELETE FROM favorites WHERE itemId=?',[x.id])
   await sql('DELETE FROM cart_lines WHERE itemId=?',[x.id])
  }
 }
 await sql("INSERT INTO settings VALUES('materials_24','done')")
}
