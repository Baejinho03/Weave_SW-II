export const occasions={'대학 축제':'campus festival','플리마켓':'craft flea market','결혼식':'wedding reception','기업 행사':'corporate event','생일 파티':'birthday party','전시회':'art exhibition'}
export const moods={'내추럴':'natural and airy','빈티지':'nostalgic vintage','미니멀':'minimalist','컬러풀':'colorful festive'}
export const swatches={'블루':['#305e8f','#8ab5cb','#f4eedf','#436e89'],'베이지':['#a5805b','#ddd0ad','#f2ead9','#bda38d'],'그린':['#366755','#9eae85','#efe6c8','#6f8469'],'핑크':['#ba6376','#ebada5','#fee5dc','#c9939e'],'화이트':['#e6e0d2','#fffef8','#e0d7c3','#f9f6ef']}
export const settings=['실내','야외']
export function typeOfProduct(name){
 return /가랜드|깃발/.test(name)?'garland':/배경|포토존/.test(name)?'backdrop':/러너|테이블/.test(name)?'runner':/배너/.test(name)?'banner':'other'
}
export function recommend(stock,p){
 const priority={'대학 축제':'garland banner backdrop runner','플리마켓':'runner garland banner backdrop','결혼식':'backdrop runner garland banner','기업 행사':'banner runner backdrop garland','생일 파티':'garland backdrop runner banner','전시회':'backdrop banner runner garland'}[p.occasion].split(' ')
 const score=x=>{
  const type=typeOfProduct(x.name)
  const fav={'내추럴':'runner','빈티지':'backdrop','미니멀':'banner','컬러풀':'garland'}[p.mood]
  return (priority.includes(type)?4-priority.indexOf(type):0)+(fav===type?1.6:0)+(p.place==='야외'&&type==='garland'?1:0)+(x.color?.includes(p.tone)?1:0)
 }
 const selected=[]
 let remaining=Number(p.budget)
 for(const x of [...stock].sort((a,b)=>score(b)-score(a)||a.price-b.price)){
  if(x.price<=remaining&&x.route==='event'&&x.stock>0&&selected.length<4){
   remaining-=x.price;selected.push(x.id)
  }
 }
 return selected
}
