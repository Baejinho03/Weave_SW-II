import {colorMentions,paletteFor} from './colors.mjs'

export const productNames={'토트백':'tote bag','파우치':'zippered pouch','앞치마':'apron','벽걸이 수납함':'hanging fabric organizer','기타':'custom textile product'}
const fabricNames={'면':'cotton','폴리에스터':'polyester','데님':'denim','울':'wool','실크':'silk'}
const features=[
 ['pocket','주머니','patch pocket',/앞주머니|뒷주머니|포켓|주머니|pockets?/gi],
 ['handle','손잡이·끈','handle or strap',/손잡이|어깨끈|가방끈|스트랩|끈|handles?|straps?/gi],
 ['zipper','지퍼','zipper',/지퍼|zipper/gi],
 ['lining','안감','lining',/안감|lining/gi],
 ['patch','장식 패치','decorative patch',/장식\s*패치|와펜|자수|embroidery|appliqu[eé]/gi],
]
const locations=[['inside','안쪽',/안쪽|내부|안감|inside|interior/i],['back','뒤쪽',/뒤쪽|뒷면|뒷주머니|뒤에|back/i],['side','옆쪽',/옆쪽|측면|옆에|side/i],['front','앞면',/앞쪽|앞면|앞에|앞주머니|전면|front/i]]
const sizes=[['large','큰',/큰|커다란|넓은|대형|large|oversized|wide/i],['small','작은',/작은|조그만|소형|small|tiny/i]]
const separator=/[,.;!?\n]|(?:그리고|하지만|대신|및)\s*/g
function lastClause(s){const parts=s.split(separator);return parts.at(-1)}
function firstClause(s){return s.split(separator)[0]}

// This is a conservative rule-based parser, not a general Korean language model.
// Preserve every original request in the image prompt even if no rule matches.
export function analyzeDesign({kind,tone,description,material='무관',width,height}){
 const palette=paletteFor(description,tone)
 const hits=features.flatMap(([type,label,en,re])=>[...description.matchAll(re)].map(m=>({type,label,en,word:m[0],index:m.index,end:m.index+m[0].length}))).sort((a,b)=>a.index-b.index)
 const parts=[]
 for(const [i,h] of hits.entries()){
  const previous=hits[i-1],next=hits[i+1]
  let before=lastClause(description.slice(previous?.end??0,h.index)).replace(/^\s*(?:은|는|이|가|을|를|와|과|에|도)?\s*/,'')
  const after=firstClause(description.slice(h.end,next?.index??description.length))
  // A color immediately following a topic marker belongs to this feature, not the next one.
  const topic=/^\s*(?:은|는|이|가|을|를)\s*/.exec(after)
  const postText=topic?after.slice(topic[0].length):''
  const postColor=colorMentions(postText)[0]
  const post=postColor&&/^(?:\s|크게|작게|선명한|진한|밝은)*$/.test(postText.slice(0,postColor.index))?postText.slice(0,postColor.end):''
  if(previous)before=before.replace(/^.{0,35}?색(?:상)?(?:으로|로)\s*(?:하고|만들고|달고|넣고|하고서)?\s*(?=.+)/,'')
  const local=before+' '+h.word+' '+post
  const negative=/^\s*(?:은|는|이|가|을|를)?\s*(?:없이|없게|없음|없는|없애|빼고|제외|달지\s*말|넣지\s*말|사용하지|금지|no\b)/i.test(after)||/(?:없는|without|no)\s*$/i.test(before)
  const mentions=colorMentions(post||before).filter(x=>!x.negative&&!palette.excluded.includes(x.color))
  const color=mentions.at(-1)?.color||null
  const location=locations.find(x=>x[2].test(local))|| (h.type==='pocket'?locations[3]:h.type==='lining'?locations[0]:null)
  const size=sizes.find(x=>x[2].test(local))||null
  const countMatch=/(?:^|\s)([1-4]|한|두|세|네)\s*(?:개|개의|장)\s*$/.exec(before)||/^\s*([1-4]|한|두|세|네)\s*개/.exec(after)
  const count=countMatch?({한:1,두:2,세:3,네:4}[countMatch[1]]||Number(countMatch[1])):null
  parts.push({...h,color,location:location?.[0]||'',locationLabel:location?.[1]||'',size:size?.[0]||'',sizeLabel:size?.[1]||'',count,negative})
 }
 let pattern=''
 if(/단색|무늬\s*없이|solid color/i.test(description))pattern='solid'
 else if(/체크|격자|gingham|checkered/i.test(description))pattern='check'
 else if(/줄무늬|스트라이프|striped/i.test(description))pattern='stripe'
 else if(/패치워크|이어\s*(?:붙|서|만들)|조각.{0,12}(?:잇|이어)|patchwork/i.test(description))pattern='patchwork'
 const pocket=parts.find(p=>p.type==='pocket'&&p.location==='front')
 const bound=new Set(parts.filter(p=>!p.negative&&p.color).map(p=>p.color))
 const accents=palette.accents.filter(c=>!bound.has(c))
 const patternLabel={solid:'단색',check:'체크',stripe:'줄무늬',patchwork:'패치워크'}[pattern]||''
 // The simple local layout can accurately depict one front pocket, a colored handle,
 // and common fabric patterns. More complex instructions are kept text-only.
 const referenceEligible=kind!=='기타'&&Boolean(productNames[kind])&&parts.length>0&&parts.every(p=>
  (p.type==='pocket'&&p.location==='front'&&(!p.count||p.count===1)&&kind!=='벽걸이 수납함')||
  (p.type==='handle'&&['토트백','앞치마'].includes(kind)&&!p.location&&!p.negative&&!p.count)||
  (p.type==='zipper'&&kind==='파우치'&&!p.negative&&!p.count))&&new Set(parts.map(p=>p.type)).size===parts.length
 return {kind,material,width,height,palette,parts,pattern,patternLabel,pocket,accents,referenceEligible}
}

export function partLabel(p){
 return [p.locationLabel,p.sizeLabel,p.color?.label,p.label,p.count?`${p.count}개`:'',p.negative?'제외':''].filter(Boolean).join(' ')
}

export function englishDesign(input,reference=false){
 const d=analyzeDesign(input), {palette}=d
 const size=Number.isFinite(d.width)&&Number.isFinite(d.height)?` The finished body is approximately ${d.width} cm wide and ${d.height} cm high; respect that aspect ratio, not including straps.`:''
 const material=fabricNames[d.material]
 const lines=[`Realistic studio product photograph of one handmade upcycled ${productNames[d.kind]||'textile product'}, shown clearly from the front, entire item visible, neutral light backdrop, no labels or text.`,
 `MAIN BODY: ${palette.base.en}${material?' '+material:' reclaimed fabric'}.${size}`,
 'Textile body materials must be reclaimed cotton, polyester, denim, wool or silk.']
 if(d.pattern)lines.push(`BODY CONSTRUCTION: ${{solid:'plain solid fabric, no patchwork or pattern',check:'checkered fabric',stripe:'striped fabric',patchwork:'visible sewn patchwork panels, distinct fabric pieces joined by seams'}[d.pattern]}.`)
 for(const p of d.parts){
  const where=p.location==='front'?'on the visible front face':p.location==='back'?'on the back':p.location==='side'?'on the side':p.location==='inside'?'inside the product':''
  const size=p.size==='large'?'large':p.size==='small'?'small':''
  const object=[p.count||'',size,p.color?.en||'',p.en,where].filter(Boolean).join(' ')
  if(p.negative)lines.push(`OMIT: ${object}.`)
  else if(p.type==='pocket')lines.push(`REQUIRED FEATURE: ${object}. ${p.color?'The pocket itself must be visibly made of '+p.color.en+' fabric from edge to edge, not merely colored seams or trim. ':''}${p.size==='large'&&p.location==='front'?'The pocket should occupy a substantial area (about half the visible body width).':''}`)
  else lines.push(`REQUIRED FEATURE: ${object}.${p.color?' Make the entire specified feature '+p.color.en+', not just its stitching.':''}`)
 }
 if(d.accents.length)lines.push(`Other requested colors: ${d.accents.map(c=>c.en).join(', ')}. Use them according to the original design, as accents only when no placement is specified.`)
 const excluded=palette.excluded.filter(c=>c!==palette.base)
 if(excluded.length)lines.push(`Avoid these excluded colors: ${excluded.map(c=>c.en).join(', ')}.`)
 if(reference)lines.push('Use input image 0 as a construction and color placement guide, not as an illustration style. Preserve the visible pocket, handles, and their colors and relative positions. Render real textile texture and natural stitching; use the written details for anything not shown in the diagram.')
 lines.push(`Original customer instructions (Korean or English, retain every requested detail): ${input.description}`)
 if(palette.conflict)lines.push(`The selected main body color ${palette.base.en} takes precedence over conflicting body-color text.`)
 return lines.join('\n')
}
