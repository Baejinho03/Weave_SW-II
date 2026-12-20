import React,{useState} from 'react'
import {ArrowRight} from 'lucide-react'
import {money,routeName} from './common'
import {report} from './report.mjs'

const label=n=>n<100000?n.toLocaleString('ko-KR'):n.toLocaleString('ko-KR',{notation:'compact',maximumFractionDigits:1})
const percent=(n,total)=>total?Number((100*n/total).toFixed(1))+'%':'—'
function Ring({n,total,title,subtitle}){
 return <div className="ringrow"><div className="ring" style={{'--fill':total?percent(n,total):'0%'}}><b>{percent(n,total)}</b></div><div><h3>{title}</h3><p>{subtitle}</p></div></div>
}
export function Dashboard({data,open}){
 const [period,P]=useState('')
 const r=report(data,period)
 const max=Math.max(1,...r.months.map(x=>x.total))
 const base=Math.max(1,...r.collections.map(x=>x.kg))
 const attempts=r.success+r.failure
 const options=[...new Set([...r.dates,...r.months.map(x=>x.key)])].sort().reverse()
 return <div className="dash">
 <section className="pane revenue">
 <div className="between"><h2>월별 매출</h2><span className="dim">최근 6개월 · 완료일 기준</span></div>
 <div className="bars">{r.months.map(({key,total})=><button key={key} title={key+' · '+money(total)} aria-label={key+' '+money(total)} aria-pressed={period===key} onClick={()=>P(period===key?'':key)}>
 <span style={{height:Math.max(2,total/max*130)}}><b>{label(total)}</b></span><small>{Number(key.slice(5))}월</small></button>)}</div>
 <p className="small">월을 선택하면 아래 사업별 실적이 바뀝니다. 단위는 원입니다.</p>
 </section>
 <section className="pane"><h2>의류 순환 현황</h2>
 <Ring title="카메라 선별 성공률" n={r.success} total={attempts} subtitle={'성공 '+r.success+'벌 · 미판독 '+r.failure+'벌 ('+percent(r.failure,attempts)+')'}/>
 <Ring title="의류 재활용률" n={r.recycled} total={r.collected} subtitle={'활용 완료 '+r.recycled+'벌 / 누적 수거 '+r.collected+'벌'}/>
 <p className="small">판독 대기는 선별 통계에서 제외합니다. 재활용은 판매·제작·납품 완료 의류를 한 벌당 한 번만 셉니다.</p>
 <div className="between review"><span>검수 완료 {r.reviewed}벌</span><b>활용 배정 {r.allocated}벌 · 제외 {r.reviewed-r.allocated}벌</b></div>
 </section>
 <section className="pane breakdown">
 <div className="between"><h2>사업별 실적</h2><select aria-label="매출 기간" value={period} onChange={e=>P(e.target.value)}><option value="">전체 기간</option>{options.map(k=><option key={k}>{k}</option>)}</select></div>
 <div className="totals"><div>완료 주문<strong>{r.count}건</strong></div><div>매출<strong>{money(r.total)}</strong></div><div>직접비 차감 이익<strong>{r.profit===null?'—':money(r.profit)}</strong></div></div>
 <table><thead><tr><th>활용처</th><th>완료</th><th>매출</th><th>이익</th><th>비용 미입력</th></tr></thead>
 <tbody>{r.models.map(x=><tr key={x.route}><td>{x.route==='custom'?'주문 제작':routeName(x.route)}</td><td>{x.count}건</td><td>{money(x.total)}</td><td>{x.profit===null?'—':money(x.profit)}</td><td>{x.missing}건</td></tr>)}</tbody></table>
 <div className="between"><p className="small">매출은 완료 주문 금액입니다. 이익은 직접비를 입력한 건만 계산하며 고정비와 세금은 제외합니다.</p>
 <button className="soft blue" onClick={()=>open(3,'완료')}>{r.missing?'직접비 미입력 '+r.missing+'건':'완료 주문 보기'} <ArrowRight size={15}/></button></div>
 </section>
 <section className="pane"><div className="between"><h2>수거 방식별 수거량</h2><button onClick={()=>open(0)}>입고 관리 <ArrowRight size={15}/></button></div>
 {!r.collections.length&&<p>수거함을 등록하면 표시됩니다.</p>}
 {r.collections.map(x=><div key={x.name} className="binmeter"><div className="between"><b>{x.name}</b><span>{x.qty}벌 · {x.kg} kg</span></div><div><i style={{width:x.kg/base*100+'%'}}/></div></div>)}
 <div className="between stockrow"><b>방문 수거 진행 중</b><button className="soft blue" onClick={()=>open(5)}>{(data.pickups||[]).filter(x=>x.stage==='접수'||x.stage==='방문 확정').length}건 관리 <ArrowRight size={15}/></button></div>
 </section>
 <section className="pane"><div className="between"><h2>소재별 가용 재고</h2><button onClick={()=>open(2)}>재고 관리 <ArrowRight size={15}/></button></div>
 <p className="small">검수 완료 후 주문에 배정되지 않은 수량입니다.</p>
 {!r.inventory.length&&<p>가용 재고가 없습니다.</p>}
 {r.inventory.map(([name,stock])=><div className="between stockrow" key={name}><b>{name}</b><span>{Object.entries(stock).map(([unit,n])=>n+unit).join(' · ')}</span></div>)}
 </section></div>
}
