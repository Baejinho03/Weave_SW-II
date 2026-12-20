import React,{useState} from 'react'
import {colors,paletteFor} from './colors.mjs'
import {conditions,complexity,textiles,detectMaterial,fits} from './tailoring.mjs'
import {Check,RefreshCw} from 'lucide-react'

const won=n=>Number(n).toLocaleString('ko-KR')+'원'
const size=p=>p.cmW+' × '+p.cmH+' cm'
const describe=p=>[p.shade,p.fabric,size(p),p.quality].join(' · ')
const name=x=>x.fabric
function Options({items}){return items.map(x=><option key={x}>{x}</option>)}

export function FabricFields({x,optional=false}){
 const base=paletteFor(x.color).accents[0]?.label||colors.find(c=>c.label===x.color)?.label
 const mat=detectMaterial(x.material||'')
 return <div className="fabricfields form">
 <h3>{optional?'제작용 원단 실측':x.name}</h3>
 <p className="small">{optional?'나중에 재고에서 등록해도 됩니다. ':''}오염과 손상 부위를 뺀 한 장의 사용 가능 치수를 입력하세요. 색상·소재·상태와 치수만 추천에 공개됩니다.</p>
 <div className="two">{['cmW','cmH'].map((k,i)=><label key={k}>사용 가능 {i?'세로':'가로'} (cm)<input type="number" required={!optional} min="1" max="500" name={k} defaultValue={x[k]||''} placeholder={i?'90':'80'}/></label>)}</div>
 <div className="two"><label>소재 분류<select name="fabric" required={!optional} defaultValue={x.fabric||(mat==='무관'?'':mat)}><option value="">소재 선택</option><Options items={textiles}/></select></label>
 <label>원단 색상<select name="shade" required={!optional} defaultValue={x.shade||base||''}><option value="">색상 선택</option><Options items={colors.map(c=>c.label)}/></select></label></div>
 <label>원단 상태<select name="quality" defaultValue={x.quality||conditions[0]}><Options items={conditions}/></select></label>
 </div>
}
export function Assignment({order,items}){
 const plan=order.plan,pref=plan?.piece
 const choices=items.filter(i=>i.route==='custom'&&i.stock&&(!plan||!i.cmW||fits(plan.spec,i)))
  .sort((a,b)=>Number(b.id===pref?.itemId)-Number(a.id===pref?.itemId)||Number(!!b.cmW)-Number(!!a.cmW))
 const [key,K]=useState(choices.find(i=>i.id===pref?.itemId)?.id||'')
 const piece=choices.find(i=>i.id===key)
 const verify=piece&&plan&&(!piece.cmW||pref&&(piece.id!==pref.itemId||describe(pref)!==describe(piece)))
 return <>
 <label>제작용 옷 배정<select name="itemId" required value={key} onChange={e=>K(e.target.value)}><option value="">재고 선택</option>{choices.map(i=><option key={i.id} value={i.id}>{i.id===pref?.itemId?'[고객 선택] ':''}{i.name} · {i.cmW?describe(i):i.color+' · 실측 미등록'}</option>)}</select></label>
 {piece&&<p className="small">{piece.spec}</p>}
 {verify&&<label className="check" key={key}><input type="checkbox" name="fabricConfirmed" required/>대체 소재 또는 미등록 치수를 직접 확인했습니다. 변경 사항을 고객에게 안내합니다.</label>}
 {!choices.length&&<p className="info">배정 가능한 소재가 없습니다. 활용처 · 재고에서 제작용 옷의 실측 정보를 확인하세요.</p>}
 </>
}
function Prices({price}){
 return <div className="priceLines">{price.lines.map(([k,n])=><div key={k} className="between"><span>{k}</span><b>{won(n)}</b></div>)}</div>
}
export function PlanSummary({plan}){
 const {price,spec,piece,assigned}=plan
 return <div className="plansummary">
 <div className="between"><b>신청 당시 예상액</b><strong>{won(price.total)}</strong></div>
 <p>{spec.kind} · {spec.width} × {spec.height} cm · {spec.level} · 소재 {spec.material}</p>
 <p>희망 원단　{piece?describe(piece)+' · '+piece.score+'점':'직원 추천 요청'}</p>
 {assigned&&<p>견적 원단　{assigned.manual?'직원 실측 · 안내 내용 참고':describe(assigned)}</p>}
 <details><summary>예상 제작비 내역</summary><Prices price={price}/></details></div>
}
export function Configure({options,set,auto}){
 return <>
 <div className="two specfields"><label>완성 가로 (cm)<input type="number" min="5" max="200" required value={options.width} onChange={e=>set('width',e.target.value)}/></label>
 <label>완성 세로 (cm)<input type="number" min="5" max="200" required value={options.height} onChange={e=>set('height',e.target.value)}/></label>
 <label>희망 소재<select value={options.material} onChange={e=>set('material',e.target.value)}><option value="자동">설명에서 찾기 · {auto}</option><Options items={['무관',...textiles]}/></select></label>
 <label>제작 난이도<select value={options.level} onChange={e=>set('level',e.target.value)}><Options items={complexity}/></select></label></div>
 </>
}
export function Recommendations({result,choice,select,reload,error}){
 if(!result)return <div className="info between" role="status">{error||'제작용 원단을 찾고 있어요…'}{error&&<button type="button" onClick={reload}>다시 확인</button>}</div>
 const {matches,cut,spec,manual}=result
 const price=choice?.price||manual
 return <div className="matching">
 <section className="recommend">
 <div className="between"><h2>추천 원단 <span>{matches.length}</span></h2><button type="button" className="refreshcloth" onClick={reload}><RefreshCw size={15}/>재고 새로고침</button></div>
 <p className="small">몸판 {cut.w} × {cut.h} cm, {cut.panels}장 기준 · 사방 시접 1 cm 포함</p>
 {matches.length>0&&!choice&&!matches.some(p=>p.shade===spec.tone)&&<p className="info">같은 기본색의 원단이 없어요. 대체 색상을 선택하거나 직원에게 추천을 요청하세요.</p>}
 {matches.length===0&&<div className="info">현재 치수에 맞는 실측 원단이 없어요. 시안을 제출하면 직원이 대체 원단을 확인해 드려요.</div>}
 <div className="swatches" role="group" aria-label="희망 원단 선택">
 {matches.map(p=><button type="button" key={p.itemId} aria-pressed={choice?.itemId===p.itemId} onClick={()=>select(p.itemId)}>
 <i style={{backgroundColor:p.hex}}/>
 <span className="swatchtext"><strong>{p.shade} {name(p)}</strong><small>{size(p)} · {p.reasons[2]}</small><small>{p.reasons.slice(0,2).join(' · ')}</small></span>
 <span className="score">{p.score}점<small>적합도</small></span>
 <span className="pick">{choice?.itemId===p.itemId&&<Check size={14}/>}</span></button>)}
 {matches.length>0&&<button className="manualpick" type="button" aria-pressed={!choice} onClick={()=>select('manual')}>직원에게 원단 추천받기 <span className="pick">{!choice&&<Check size={14}/>}</span></button>}
 </div>
 <p className="small">기본색 40점 · 소재 30점 · 상태 15점 · 원단 활용도 15점 기준으로 최대 3개를 추천합니다. 화면 색상은 참고용입니다.</p>
 </section>
 <section className="pricing" aria-live="polite">
 <div className="between"><h2>예상 제작비</h2><span className="tag">시연 단가</span></div>
 <strong className="estimate">{won(price.total)}</strong>
 <p>{spec.kind} · {spec.width} × {spec.height} cm · {spec.level}</p>
 <Prices price={price}/>
 <p className="small">{choice?choice.shade+' '+name(choice)+' 기준':'원단 미지정 기준'} · 배송비 별도</p>
 <details><summary>계산 기준 보기</summary><p className="small">기본 규격 대비 몸판 면적과 제작 난이도에 따라 가공비·인건비·부자재비가 달라집니다. 보강이 필요하면 가공비에 2,000원이 추가됩니다. 예상 사업 이익은 직접비의 25%이며 100원 단위로 반올림합니다.</p></details>
 <p className="small">끈·주머니와 원단 결은 견적 단계에서 확인해요. {spec.kind==='기타'?'기타 제품은 단일 몸판을 가정합니다. ':''}직원이 최종 견적을 제안할 때 재고가 배정됩니다.</p>
 </section>
 </div>
}
