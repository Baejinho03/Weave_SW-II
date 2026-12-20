// Shared between the studio, the local drawing and the FLUX prompt.
export const colors = [
  ['블루','blue','#3568bf','파랑|파란|파랗게|파란빛|청색|블루'],
  ['레드','red','#dc253d','빨강|빨간|빨갛게|적색|빨간빛|레드|붉은'],
  ['퍼플','purple','#8639c4','보라|자주색|퍼플|바이올렛|보랏빛|보라빛|violet'],
  ['그린','green','#2e8855','초록|녹색|그린|초록빛'],
  ['옐로','yellow','#f6cb29','노랑|노란|노랗게|황색|옐로우?'],
  ['오렌지','orange','#f17825','주황|오렌지'],
  ['핑크','pink','#ed88ab','분홍|분홍빛|핑크'],
  ['브라운','brown','#865336','갈색|브라운|밤색'],
  ['블랙','black','#20232c','검정|검은|검게|까만|검은빛|블랙|흑색|검은색'],
  ['화이트','white','#fafafa','하양|하얀|흰|화이트|백색'],
  ['그레이','gray','#989da3','회색|그레이|grey'],
  ['네이비','navy blue','#192f59','남색|네이비|네이비 블루|navy'],
  ['스카이블루','sky blue','#80cef8','하늘색|스카이 ?블루|연파랑'],
  ['민트','mint green','#6bcab1','민트|mint'],
  ['베이지','beige','#d2b995','베이지'],
  ['아이보리','ivory','#fff8e2','아이보리'],
  ['라벤더','lavender','#bb98ed','연보라|라벤더'],
  ['버건디','burgundy','#861e40','버건디|와인색'],
  ['카키','khaki','#787548','카키'],
  ['청록','teal','#178c87','청록|틸색'],
  ['라임','lime green','#9bd645','연두|라임'],
  ['코랄','coral','#ef7d71','코랄'],
].map(([label,en,hex,alias])=>({label,en,hex,alias}))

const tokens = colors.flatMap(color=>[...color.alias.split('|'),color.en].map(word=>({word,color})))
  .sort((a,b)=>b.word.length-a.word.length)
const pattern = word => /[a-z]/i.test(word) ? '(?<![a-z])'+word+'(?![a-z])' :
  word==='보라'?'보라(?!고|며|는)':word==='흰'?'흰(?=색|\\s|천|바탕|끈|옷|실|꽃|줄|점|$)':word
const re = new RegExp(tokens.map(t=>'('+pattern(t.word)+')').join('|'),'gi')

export function colorMentions(description) {
  const found=[]
  for (const match of description.normalize('NFC').matchAll(re)) {
    const index=match.slice(1).findIndex(value=>value!==undefined)
    const color=tokens[index].color
    const tail=match.input.slice(match.index+match[0].length)
    const negative=/^(?:색상?|빛)?\s*(?:은|는|이|가|을|를)?\s*(?:말고|제외|빼고|없이|대신|쓰지|아닌|아니라|금지)/.test(tail)
    found.push({color,index:match.index,end:match.index+match[0].length,negative})
  }
  return found
}

export function paletteFor(description, fallback='블루') {
  const requested=[], excluded=[]
  for(const {color,negative} of colorMentions(description)){
    const list=negative?excluded:requested
    if(!list.includes(color))list.push(color)
  }
  const base=colors.find(c=>c.label===fallback)||colors[0]
  const accents=requested.filter(c=>c!==base&&!excluded.includes(c))
  return {base,accents,excluded,conflict:excluded.includes(base)}
}

export function colorInstruction({base,accents},room) {
  if(!accents.length)return 'Main fabric body in '+base.en+'.'
  const start='Main fabric body in '+base.en+'. Requested colors: '
  const names=accents.map(c=>c.en)
  while(names.length>1 && (start+names.join(' and ')+'.').length>room)names.pop()
  return start+names.join(' and ')+'.'
}

// Keep the prompt compatible with an earlier server's 600-character limit.
export function imageBrief(kind,description,palette) {
  const instruction=colorInstruction(palette,600-kind.length-description.length-6)
  return kind+' · '+instruction+' · '+description
}

export function sketchPalette(palette) {
  const base=palette.base.hex
  function shade(amount) {
    const channels=base.slice(1).match(/../g).map(s=>parseInt(s,16))
    return 'rgb('+channels.map(n=>Math.round(n*(1-Math.abs(amount))+(amount>0?255*amount:0))).join(',')+')'
  }
  return [base,shade(.11),shade(-.08),shade(.05)]
}

// Keep the format readable by previous versions and by staff exporting the order.
export function designSummary(kind, description, palette) {
  const list=palette.accents.map(c=>c.label).join(', ')
  return kind+' · 기본 '+palette.base.label+(list?' · 포인트 '+list:'')+' · '+description
}

export function orderPalette(details) {
  const result=/^\[(?:AI 생성|간편 시안|직접 첨부)\] [^·\n]+ · 기본 ([^·\n]+?)(?: · 포인트 ([^·\n]+?))? · /.exec(details||'')
  if(!result) return null
  const base=colors.find(c=>c.label===result[1])
  if(!base) return null
  const accents=(result[2]||'').split(', ').map(name=>colors.find(c=>c.label===name)).filter(c=>c&&c!==base)
  return {base,accents}
}
