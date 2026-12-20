import {colors} from './colors.mjs'
import {materials} from '../materials.mjs'

// Finished width, height, panel count, sewing labor and notions at the default size.
export const patterns={
 '토트백':[35,40,2,12000,3000],
 '파우치':[22,16,2,8000,2500],
 '앞치마':[60,75,1,15000,3500],
 '벽걸이 수납함':[35,50,2,16000,4000],
 '기타':[30,30,1,14000,3000]
}
export const textiles=materials
export const complexity=['기본','포켓·지퍼 추가','패치워크·복합 장식']
export const conditions=['양호','보강 필요']
export function detectMaterial(s){
 for(const [label,re] of [['데님',/데님|청바지|denim/i],['면',/(?:^|[^가-힣])면(?:직|소재|원단|으로|을|이|[^가-힣]|$)|코튼|cotton/i],['울',/울|모직|양모|wool/i],['폴리에스터',/폴리|polyester/i],['실크',/실크|silk/i]])if(re.test(s))return label
 return '무관'
}
export function defaults(kind){
 const [width,height]=patterns[kind]
 return {width,height,level:complexity[0],material:'자동'}
}
export function cut({kind,width,height}){
 const panels=patterns[kind][2],w=width+2,h=height+2
 return {panels,w,h,area:panels*w*h}
}
// Try both layouts and a 90 degree turn. Grain, straps and pockets require final review.
export function fits(spec,piece){
 const {panels,w,h}=cut(spec)
 return [[w*panels,h],[w,h*panels]].some(([a,b])=>
  (piece.cmW>=a&&piece.cmH>=b)||(piece.cmW>=b&&piece.cmH>=a))
}
const groups=[['블루','네이비','스카이블루'],['블랙','그레이'],['아이보리','화이트','베이지'],['핑크','레드','버건디','코랄'],['퍼플','라벤더'],['그린','카키','라임'],['민트','청록'],['옐로','오렌지','브라운']]
export function rank(spec,pieces){
 const {area}=cut(spec)
 return pieces.filter(p=>materials.includes(p.fabric)&&fits(spec,p)).map(p=>{
  const exact=spec.tone===p.shade
  const similar=groups.some(g=>g.includes(spec.tone)&&g.includes(p.shade))
  const same=spec.material===p.fabric,any=spec.material==='무관'
  const clean=p.quality===conditions[0]
  const size=Math.round(15*area/(p.cmW*p.cmH))
  const score=(exact?40:similar?24:0)+(same||any?30:0)+(clean?15:6)+size
  return {...p,score,hex:colors.find(c=>c.label===p.shade)?.hex,
    reasons:[exact?'기본색 일치':similar?'유사한 색상':'다른 색상',any?'소재 무관':same?'소재 일치':'대체 소재',clean?'상태 양호':'보강 필요']}
 }).sort((x,y)=>y.score-x.score||x.itemId.localeCompare(y.itemId))
}
export function estimate(spec,piece){
 const [w,h,count,labor,trims]=patterns[spec.kind]
 const ratio=cut(spec).area/((w+2)*(h+2)*count)
 const extra=[0,3000,7000][complexity.indexOf(spec.level)]
 const material=piece?.fabric||spec.material
 const handling=material==='울'?1500:material==='실크'?1500:material==='폴리에스터'?500:0
 const round=n=>Math.round(n/100)*100
 const lines=[
  ['원단 가공비',round(3000*ratio)+handling+(piece?.quality==='보강 필요'?2000:0)],
  ['세탁·소독비',2000],
  ['제작 인건비',round(labor*(0.6+0.4*ratio))+extra],
  ['부자재비',trims+[0,1000,2000][complexity.indexOf(spec.level)]]
 ]
 const direct=lines.reduce((n,[,x])=>n+x,0)
 const margin=round(direct*0.25)
 return {lines:[...lines,['예상 사업 이익',margin]],total:direct+margin}
}
