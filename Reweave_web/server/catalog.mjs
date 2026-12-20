import {readFileSync} from 'node:fs'
import {marketExamples} from './market-examples.mjs'
import {fabrics} from './fabric-catalog.mjs'

export async function installCatalog(sql,id,lock){
 const settings=new Map((await sql('SELECT * FROM settings'+lock)).map(r=>[r.k,r.val]))
 if(settings.get('seeded')!=='demo')return
 const photo=async file=>{
  if(file==null)return ''
  const key=id()
  const image=readFileSync(new URL('../public/'+file+'.png',import.meta.url))
  await sql('INSERT INTO images VALUES(?,?)',[key,'data:image/png;base64,'+image.toString('base64')])
  return key
 }
 // Preserve real inventory and historical order IDs. Only add missing demo listings.
 const add=async ([name,r,mat,color,spec,price,stock],pic,index)=>{
  const [old]=await sql("SELECT id FROM items WHERE name=? AND route=? AND source='마켓 시연'",[name,r])
  if(old)return old.id
  const key=id()
  await sql('INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[key,null,name,'마켓 시연','',mat,color,spec,r==='resale'?'온전함':'가공 가능',r,price,stock,pic,Date.UTC(2020,0,1)-index*1000])
  return key
 }
 // Upgrade older demo databases without replacing user photos or inventory.
 const backfill=async()=>{
  if(settings.has('market_photos_26'))return
  const fill=async(names,route,material,file)=>{
   const rows=[]
   for(const name of names)rows.push(...await sql("SELECT id FROM items WHERE name=? AND route=? AND material=? AND source='마켓 시연' AND batchId IS NULL AND (photo IS NULL OR photo='')",[name,route,material]))
   if(!rows.length)return
   const pic=await photo(file)
   for(const {id:key} of rows)await sql('UPDATE items SET photo=? WHERE id=? AND (photo IS NULL OR photo=\'\')',[pic,key])
  }
  for(const row of marketExamples)if(row[7]>=26)await fill([row[0]],row[1],row[2],'market/'+row[7])
  for(const f of fabrics)if(f.image>=31)await fill([f.name,f.name+' 자투리'],'fabric',f.material,'fabrics/'+f.image)
  await sql("INSERT INTO settings VALUES('market_photos_26','done')")
 }
 if(settings.has('market_24')){await backfill();return}
 for(const [i,row] of marketExamples.entries()){
  await add(row,await photo(row[7]==null?null:'market/'+String(row[7]).padStart(2,'0')),i)
 }
 for(const [i,f] of fabrics.entries()){
  const pic=await photo(f.image==null?null:'fabrics/'+f.image)
  for(const mode of ['size','weight']){
   const cut=mode==='size',name=f.name+(cut?'':' 자투리')
   const spec=cut?f.w+' × '+f.h+' cm · 한 장 최대 재단 규격':'혼합 크기 조각 · 100g 단위, 최소 500g'
   const key=await add([name,'fabric',f.material,f.color,spec,cut?f.price:f.weightPrice,cut?f.stock:35],pic,(cut?30:70)+i)
   if(!(await sql('SELECT itemId FROM fabric_specs WHERE itemId=?',[key])).length)
    await sql('INSERT INTO fabric_specs VALUES(?,?,?,?,?)',[key,mode,f.w,f.h,f.group])
  }
 }
 await sql("INSERT INTO settings VALUES('market_24','done')")
 await backfill()
}
