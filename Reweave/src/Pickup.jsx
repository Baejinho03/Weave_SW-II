import {copyReceipt} from './phone.js'
import React,{useState} from 'react'
import {Truck,MapPin,CalendarDays,PackageCheck,ArrowRight,Search,Copy,CheckCircle2,Phone} from 'lucide-react'
import {materials} from '../materials.mjs'
import {pickupSlots,pickupStages,pickupOpen} from '../pickup-model.mjs'
import {api,Head,Action,Contact,Modal,day,fmt,notify,values,useAction} from './common'

const slotOptions=()=>pickupSlots.map(s=><option key={s}>{s}</option>)
const short=x=>x.slice(0,6).toUpperCase()
const stateClass=x=>x.stage==='수거 완료'?'complete':x.stage==='취소'?'cancelled':x.stage==='방문 확정'?'scheduled':''
function Badge({x}){return <span className={'pickupBadge '+stateClass(x)}>{x.stage}</span>}

function Details({x,history=true}){
 return <div className="form pickupDetails">
  <div className="between"><div><span className="small">접수번호</span><h3>{x.id}</h3></div><Badge x={x}/></div>
  <dl>
   <div><dt>신청자</dt><dd>{x.customer} · {x.phone}</dd></div>
   <div><dt>수거 주소</dt><dd>{x.address}{x.addressDetail?' '+x.addressDetail:''}</dd></div>
   <div><dt>희망 일정</dt><dd>{x.preferredDay}<br/>{x.preferredSlot}</dd></div>
   <div><dt>확정 일정</dt><dd>{x.confirmedDay?<>{x.confirmedDay}<br/>{x.confirmedSlot}</>:'일정 조율 중'}</dd></div>
   <div><dt>예상 수량</dt><dd>{x.estimatedQty}벌</dd></div>
   <div><dt>신청 소재</dt><dd>{x.materials?.length?x.materials.join(' · '):'검수 시 확인'}</dd></div>
   {x.batchId&&<div><dt>실제 수거량</dt><dd>{x.collectedDay} · {x.collectedQty}벌 · {x.collectedWeight} kg</dd></div>}
  </dl>
  {x.notes&&<div><b>방문 요청 사항</b><p className="pre">{x.notes}</p></div>}
  {x.reply&&<div className="info pre">직원 안내<br/>{x.reply}</div>}
  {history&&x.history?.length>0&&<div className="pickupHistory"><h3>진행 이력</h3>{x.history.map((h,i)=><div key={i}><span className="historyDot"/><div><b>{h.stage}</b><p>{h.message}</p><small>{fmt(h.stamp)}</small></div></div>)}</div>}
 </div>
}

export function Pickup({data,refresh}){
 const [busy,run]=useAction(),[selected,S]=useState([]),[receipt,R]=useState(null),[lookup,L]=useState(null),[creds,C]=useState(null)
 const [formKey,K]=useState(0),[lookupKey,LK]=useState(0)
 const member=data.member
 const open=async b=>{const x=await api('pickupLookup',b);C(b);L(x)}
 const submit=e=>{
  const b=values(e)
  run(async()=>{
   const result=await api('pickupCreate',{...b,materials:selected,consent:!!b.consent})
   if(!member)localStorage.lastPickup=result.id
   R(result)
   C({id:result.id,phone:b.phone})
   L(null);S([]);K(n=>n+1);LK(n=>n+1)
   await refresh()
  })
 }
 const cancel=()=>run(async()=>{
  await api('pickupCancel',{...creds,stage:lookup.stage})
  await open(creds);await refresh();notify('방문 수거 신청이 취소되었습니다.')
 })
 return <div className="pickupPage">
  <Head title="가정 방문 수거" sub="수거함까지 옷을 옮기기 어렵다면, 가정에서 직접 수거할 수 있도록 방문을 신청하세요."/>
  <section className="pickupIntro">
   <div className="pickupIntroLead"><span className="pickupIcon"><Truck size={30}/></span><div><h2>헌 옷, 집에서 편하게 보내세요.</h2><p>신청 후 담당자가 수거 가능 지역과 방문 일정을 확인합니다.</p></div></div>
   <div className="pickupSteps">
    <div><MapPin size={20}/><b>주소와 희망일 신청</b></div><ArrowRight size={17}/>
    <div><CalendarDays size={20}/><b>방문 일정 확정</b></div><ArrowRight size={17}/>
    <div><PackageCheck size={20}/><b>의류 수거·입고</b></div>
   </div>
  </section>
  <div className="pickupColumns">
   <section className="pane form pickupApplication">
    <h2>방문 수거 신청</h2>
    <form key={formKey} className="form" onSubmit={submit}>
     <fieldset disabled={busy}>
      <Contact member={member}/>
      <label>수거 주소<input name="address" required maxLength="180" autoComplete="street-address" placeholder="예) 부산광역시 남구 ○○로 123"/></label>
      <label>상세 주소<input name="addressDetail" maxLength="100" placeholder="동·호수 또는 방문 위치"/></label>
      <div className="two">
       <label>희망 방문일<input type="date" name="preferredDay" required min={day()} defaultValue={day()}/></label>
       <label>희망 시간대<select name="preferredSlot" required>{slotOptions()}</select></label>
      </div>
      <label>예상 수거 수량 (벌)<input name="estimatedQty" type="number" min="1" max="10000" step="1" required placeholder="예) 15"/></label>
      <div className="pickupMaterials"><b>수거할 의류 소재 (선택)</b><div>{materials.map(m=><button type="button" aria-pressed={selected.includes(m)} key={m} onClick={()=>S(old=>old.includes(m)?old.filter(x=>x!==m):[...old,m])}>{selected.includes(m)&&<CheckCircle2 size={15}/>} {m}</button>)}</div><p className="small">소재를 모르는 경우 선택하지 않아도 됩니다. 수거 후 직원과 카메라가 확인합니다.</p></div>
      <label>방문 요청 사항<textarea name="notes" rows="3" maxLength="500" placeholder="수거할 의류의 상태, 보관 위치 등 (출입 비밀번호는 작성하지 마세요)"/></label>
      <label className="check"><input type="checkbox" name="consent" required/>방문 일정 조율과 수거를 위해 신청 정보(연락처, 주소)를 이용하는 데 동의합니다.</label>
      <p className="small">접수만으로 방문이 확정되지는 않습니다. 수거 가능 여부와 비용이 발생하는 경우 담당자가 별도로 안내합니다.</p>
      <Action busy={busy}><Truck size={18}/>방문 수거 신청하기</Action>
     </fieldset>
    </form>
   </section>
   <aside className="pickupRight">
    <section className="pane form">
     <h2>수거 신청 조회</h2>
     <p>접수번호와 신청 시 연락처로 방문 일정과 수거 상태를 확인하세요.</p>
     <form key={lookupKey} className="form" onSubmit={e=>{const b=values(e);L(null);run(()=>open(b))}}>
      <label>접수번호<input name="id" required maxLength="20" defaultValue={receipt?.id||(!member?localStorage.lastPickup:'')||''}/></label>
      <label>연락처<input name="phone" required type="tel" maxLength="20" defaultValue={member?.phone} placeholder="010-0000-0000"/></label>
      <Action busy={busy}><Search size={17}/>신청 조회하기</Action>
     </form>
     {member&&<><hr/><h3>내 방문 수거 신청</h3>{!(data.pickups||[]).length?<p className="small">아직 신청 내역이 없습니다.</p>:<div className="pickupHistoryList">{data.pickups.map(x=><button key={x.id} className="pickupListButton" disabled={busy} onClick={()=>run(()=>open({id:x.id}))}><span><b>{x.preferredDay} · {x.estimatedQty}벌</b><small>{x.id}</small></span><Badge x={x}/><ArrowRight size={16}/></button>)}</div>}</>}
    </section>
    <section className="pane form pickupGuide"><h3>수거 전 확인해 주세요</h3><ul><li>깨끗하고 마른 의류를 한곳에 모아 주세요.</li><li>면·폴리에스터·데님·울·실크 의류를 우선 수거합니다.</li><li>오염이나 심한 손상이 있는 의류는 검수 결과에 따라 활용이 제한됩니다.</li><li>실제 수거량은 방문 후 직원이 확인해 등록합니다.</li></ul></section>
   </aside>
  </div>
  {receipt&&<Modal title="방문 수거 신청이 접수되었습니다" close={()=>R(null)}>
   <div className="form"><p>담당자가 방문 가능한 일정과 수거 조건을 확인할 예정입니다. 아래 접수번호를 보관하세요.</p><div className="info between"><b className="receipt-number">{receipt.id}</b><button className="icon" aria-label="접수번호 복사" onClick={()=>copyReceipt(receipt.id,notify)}><Copy size={18}/></button></div><button className="primary" onClick={()=>{R(null);run(()=>open(creds))}}>신청 상태 확인</button></div>
  </Modal>}
  {lookup&&<Modal title="방문 수거 상세" close={()=>L(null)}>
   <Details x={lookup}/>
   {pickupOpen(lookup.stage)&&<button className="soft full pickupCancel" disabled={busy} onClick={()=>{if(confirm('방문 수거 신청을 취소할까요?'))cancel()}}>방문 신청 취소</button>}
  </Modal>}
 </div>
}

function AdminEditor({x,busy,run,load,close,openIntake}){
 const [mode,M]=useState(x.stage==='접수'?'schedule':'complete')
 const submit=e=>{const b=values(e);run(async()=>{
  await api({schedule:'pickupSchedule',complete:'pickupComplete',cancel:'pickupCancel'}[mode],{...b,id:x.id,stage:x.stage,checked:!!b.checked})
  close();await load();notify(mode==='complete'?'수거를 완료하고 입고 기록을 생성했습니다.':mode==='schedule'?'방문 일정을 저장했습니다.':'신청을 취소했습니다.')
 })}
 const minDay=x.confirmedDay||day()
 return <div className="form">
  <Details x={x}/>
  {pickupOpen(x.stage)&&<><hr/><form className="form" onSubmit={submit}>
   <fieldset disabled={busy}>
    <label>처리할 작업<select value={mode} onChange={e=>M(e.target.value)}>
     {x.stage==='방문 확정'&&<option value="complete">수거 완료 및 입고</option>}
     <option value="schedule">{x.stage==='접수'?'방문 일정 확정':'방문 일정 변경'}</option>
     <option value="cancel">신청 취소</option>
    </select></label>
    {mode==='schedule'&&<div className="two"><label>확정 방문일<input name="confirmedDay" type="date" min={day()} required defaultValue={(x.confirmedDay||x.preferredDay)<day()?day():(x.confirmedDay||x.preferredDay)}/></label><label>방문 시간대<select name="confirmedSlot" required defaultValue={x.confirmedSlot||x.preferredSlot}>{slotOptions()}</select></label></div>}
    {mode==='complete'&&<>
     <label>실제 수거일<input name="collectedDay" type="date" required min={minDay} max={day()} defaultValue={day()}/></label>
     <div className="two"><label>실제 수거 수량 (벌)<input name="collectedQty" type="number" min="1" max="10000" required defaultValue={x.estimatedQty}/></label><label>실제 수거 무게 (kg)<input name="collectedWeight" type="number" min="0.01" max="10000" step=".01" required placeholder="예) 7.5"/></label></div>
     <label className="check"><input name="checked" type="checkbox" required/>수거와 계량을 마쳤으며 실제 수량을 확인했습니다.</label>
     <p className="info">입고 기록이 한 번 생성되며, 수거함 · 입고에서 의류별 카메라 선별 및 검수를 진행할 수 있습니다.</p>
    </>}
    <label>{mode==='cancel'?'취소 사유':'고객에게 보낼 안내 (선택)'}<textarea name="reply" required={mode==='cancel'} maxLength="500" rows="2" placeholder="방문 가능 여부, 일정 또는 수거 조건 안내"/></label>
    <Action busy={busy} disabled={busy||(mode==='complete'&&minDay>day())}>{mode==='schedule'?'일정 저장':mode==='complete'?'수거 완료 기록':'신청 취소'}</Action>
    {mode==='complete'&&minDay>day()&&<p className="small">확정 방문일 이후 수거 완료 기록을 등록할 수 있습니다.</p>}
   </fieldset>
  </form></>}
  {x.stage==='수거 완료'&&<><div className="info">입고 번호 {x.batchId} · 의류를 개별 등록해 검수할 수 있습니다.</div><button className="primary" onClick={()=>{close();openIntake(x.batchId)}}>수거분 입고 등록 <ArrowRight size={17}/></button></>}
 </div>
}

export function PickupAdmin({data,load,openIntake}){
 const [filter,F]=useState('전체'),[query,Q]=useState(''),[busy,run]=useAction(),[detail,D]=useState(null)
 const rows=(data.pickups||[]).filter(x=>(filter==='전체'||x.stage===filter)&&[x.customer,x.address,x.phone,x.id].join(' ').includes(query.trim()))
 const counts=(stage)=>(data.pickups||[]).filter(x=>x.stage===stage).length
 return <section className="pickupAdmin">
  <div className="between toolbar"><h2>가정 방문 수거 관리</h2><div className="search"><Search size={17}/><input aria-label="방문 수거 검색" placeholder="이름, 주소, 접수번호 검색" type="search" value={query} onChange={e=>Q(e.target.value)}/></div></div>
  <div className="pickupAdminCounts">{pickupStages.map(s=><button key={s} onClick={()=>F(filter===s?'전체':s)} aria-pressed={filter===s}><span>{s}</span><strong>{counts(s)}건</strong></button>)}</div>
  <div className="filters pickupAdminFilters">{['전체',...pickupStages].map(s=><button key={s} className={filter===s?'active':''} onClick={()=>F(s)}>{s}</button>)}</div>
  <div className="list">{!rows.length?<p className="empty">해당하는 방문 수거 신청이 없습니다.</p>:rows.map(x=><div key={x.id} className="record">
   <div className="pickupAdminRecord"><div><Badge x={x}/> <b>{x.customer} · {short(x.id)}</b></div><p><MapPin size={15}/> {x.address} {x.addressDetail}</p><p><CalendarDays size={15}/> {x.confirmedDay||x.preferredDay} · {x.confirmedSlot||x.preferredSlot}</p><p><Phone size={15}/> {x.phone} · {x.batchId?x.collectedQty+'벌 · '+x.collectedWeight+'kg':'예상 '+x.estimatedQty+'벌'}</p></div>
   <button className="soft blue" disabled={busy} onClick={()=>run(async()=>D(await api('pickupLookup',{id:x.id})))}>상세 처리 <ArrowRight size={16}/></button>
  </div>)}</div>
  {detail&&<Modal title="방문 수거 상세 처리" close={()=>D(null)}><AdminEditor key={detail.id} x={detail} busy={busy} run={run} load={load} close={()=>D(null)} openIntake={openIntake}/></Modal>}
 </section>
}
