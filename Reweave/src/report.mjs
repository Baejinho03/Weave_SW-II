import {routes,selected} from '../model.mjs'
import {materials} from '../materials.mjs'
const sum=(rows,field)=>rows.reduce((acc,x)=>acc+Number(x[field]),0)
const monthKey=t=>new Date(Number(t)+32400000).toISOString().slice(0,7)
export function report({orders,items,batches,bins},period='',now=Date.now()){
 const month=monthKey(now)
 const complete=orders.filter(x=>x.stage==='완료')
 const dates=[...new Set(complete.filter(x=>x.completed).map(x=>monthKey(x.completed)))].sort().reverse()
 const months=Array.from({length:6},(_,i)=>{
  const date=new Date(month+'-01T00:00:00Z')
  date.setUTCMonth(date.getUTCMonth()+i-5)
  const key=date.toISOString().slice(0,7)
  return {key,total:sum(complete.filter(x=>x.completed&&monthKey(x.completed)===key),'total')}
 })
 const scope=complete.filter(x=>!period||x.completed&&monthKey(x.completed)===period)
 function amounts(rows){
  const recorded=rows.filter(x=>x.cost!=null)
  return {count:rows.length,total:sum(rows,'total'),missing:rows.length-recorded.length,
   profit:recorded.length?sum(recorded,'total')-sum(recorded,'cost'):null}
 }
 const models=[...selected,'resale','custom'].map(route=>({route,...amounts(scope.filter(x=>x.route===route))})).sort((a,b)=>b.total-a.total)
 const collections=bins.map(x=>{
  const lots=batches.filter(b=>b.binId===x.id)
  return {name:x.name,qty:sum(lots,'qty'),kg:Number(sum(lots,'weight').toFixed(2))}
 })
 const visits=batches.filter(b=>b.binId===null)
 if(visits.length)collections.push({name:'가정 방문 수거',qty:sum(visits,'qty'),kg:Number(sum(visits,'weight').toFixed(2))})
 collections.sort((a,b)=>b.kg-a.kg)
 const inventory=new Map()
 for(const x of items){
  if(!x.stock||!routes[x.route]||x.route==='reject'||!materials.includes(x.material))continue
  const label=x.material,unit=x.sale?.mode==='weight'?'g':x.photo==='s0'?'세트':routes[x.route][2]
  if(!inventory.has(label))inventory.set(label,{})
  const entry=inventory.get(label)
  entry[unit]=(entry[unit]||0)+x.stock*(unit==='g'?100:1)
 }
 const success=items.filter(x=>x.source==='카메라 선별').length
 const failure=items.filter(x=>x.source==='카메라 미판독').length
 const reviewed=items.filter(x=>routes[x.route]&&x.batchId!==null)
 const allocated=reviewed.filter(x=>x.route!=='reject').length
 const extras=new Set(items.filter(x=>x.batchId===null).map(x=>x.id))
 const recycled=new Set(complete.map(o=>o.itemId).filter(id=>id&&!extras.has(id))).size
 return {dates,months,models,...amounts(scope),collections,inventory:[...inventory],success,failure,
  reviewed:reviewed.length,allocated,recycled,collected:sum(batches,'qty')}
}
