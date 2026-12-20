import {routes} from './model.mjs'
// Pilot policy, KRW. Minimum is a per-product order total, not an extra fee.
export const fabricPolicy={minSize:10,minWeightUnits:5,cutFee:500,minTotal:3000}
export function fabricQuote(price,mode,qty,width,height){
 const p=fabricPolicy
 const material=mode==='size'?Math.ceil(price*width*height/10000)*qty:price*qty
 const fee=mode==='size'?p.cutFee*qty:0
 return {material,fee,total:Math.max(p.minTotal,material+fee)}
}
export function remnants(W,H,w,h){return [[W-w,H],[w,H-h]].filter(([a,b])=>a>=fabricPolicy.minSize&&b>=fabricPolicy.minSize)}
export const priceUnit=x=>x.sale?.mode==='weight'?'100g':x.sale?.mode==='size'?'m²':x.route==='event'?'1회':x.photo==='s0'?'세트':routes[x.route]?.[2]||'점'
export const quantityLabel=(x,n)=>x.sale?.mode==='weight'?(n*100).toLocaleString('ko-KR')+'g':n+(x.photo==='s0'||x.title==='워시드 데님 원단 3종'?'세트':routes[x.route]?.[2]||'점')
export function stockTotal(items,route){
 const group=items.filter(x=>x.route===route)
 if(route!=='fabric')return group.reduce((n,x)=>n+x.stock,0)+routes[route][2]
 const totals=new Map()
 for(const x of group){
  const unit=x.sale?.mode==='weight'?'g':x.photo==='s0'?'세트':'장'
  totals.set(unit,(totals.get(unit)||0)+x.stock*(unit==='g'?100:1))
 }
 return [...totals].map(([unit,n])=>n.toLocaleString('ko-KR')+unit).join(' · ')||'0장'
}
export const lineTotal=x=>x.sale?fabricQuote(x.price,x.sale.mode,x.qty,x.width,x.height).total:x.qty*x.price
export const startPrice=x=>x.sale?fabricQuote(x.price,x.sale.mode,x.sale.mode==='weight'?fabricPolicy.minWeightUnits:1,fabricPolicy.minSize,fabricPolicy.minSize).total:x.price

