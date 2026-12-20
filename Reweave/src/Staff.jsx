import React,{useEffect,useState} from 'react'
import {Plus,RefreshCw,LogOut,ArrowRight,ShieldCheck} from 'lucide-react'
import {routes,selected,pipeline,grade} from '../model.mjs'
import {materials} from '../materials.mjs'
import {Head,Modal,Action,api,day,fmt,money,notify,values,useAction,routeName,UploadField,Photo,RequestDetails} from './common'
import {quantityLabel,priceUnit,stockTotal} from '../fabric-pricing.mjs'
import {FabricFields,Assignment} from './Fitting'
import {Dashboard} from './Dashboard'
import {PickupAdmin} from './Pickup'
const queue=['selected','camera','pending']
const short=id=>id.slice(0,6).toUpperCase()
const binName=(data,key)=>key===null?'가정 방문 수거':data.bins.find(x=>x.id===key)?.name||'수거분'
const left=(data,x)=>x.qty-data.items.filter(i=>i.batchId===x.id).length
function Bin({x={}}){return <>
 <label>수거함 이름<input required name="name" defaultValue={x.name} placeholder="예) 중앙도서관 정문"/></label>
 <label>상세 위치<input required name="address" defaultValue={x.address}/></label>
 <div className="two"><label>설치일<input name="installed" type="date" defaultValue={x.installed||day()} max={day()} required/></label><label>다음 수거 예정일<input name="planned" type="date" defaultValue={x.planned}/></label></div>
 <label className="check"><input name="active" type="checkbox" defaultChecked={x.active!==0}/>운영 중 · 고객에게 위치 공개</label></>}
function Batch({data,x}){return <>
 <label>수거함<select name="binId" defaultValue={x?.id} required>{data.bins.filter(i=>i.active).map(b=><option value={b.id} key={b.id}>{b.name}</option>)}</select></label>
 <label>수거일<input name="day" type="date" defaultValue={day()} max={day()} required/></label>
 <div className="two"><label>수량 (벌)<input name="qty" type="number" min="1" required/></label><label>무게 (kg)<input name="weight" type="number" min="0.01" step="0.01" required/></label></div></>}
function Attach({image,set}){return <div className="row"><UploadField set={set}/>{image&&<><img className="mini" src={image} alt="첨부"/><button type="button" className="soft" onClick={()=>set('')}>제거</button></>}</div>}
function Intake({data,x,image,set}){
 const [tag,T]=useState('상표 확인')
 return <>
 <label>수거분<select name="batchId" defaultValue={x?.id} required>{data.batches.filter(b=>left(data,b)>0).map(b=><option key={b.id} value={b.id}>{binName(data,b.binId)} · {b.day} · {short(b.id)} · 잔여 {left(data,b)}벌</option>)}</select></label>
 <div className="two"><label>의류명<input name="name" placeholder="예) 청바지" required/></label><label>색상<input name="color" required/></label></div>
 <label>상표 판독<select name="source" value={tag} onChange={e=>T(e.target.value)}><option>상표 확인</option><option>라벨 없음</option><option>지원 대상 아님</option></select></label>
 {tag==='상표 확인'?<div className="two"><label>상표명<input name="brand" placeholder="직원 직접 입력"/></label><label>소재 분류<select name="material" required><option value="">선택</option>{materials.map(t=><option key={t}>{t}</option>)}</select></label></div>:<p className="info">{tag==='지원 대상 아님'?'지원하지 않는 소재는 직원 검수에서 제외 처리하세요.':'카메라 결과 대기 목록에 등록됩니다. 팀원 모듈의 판독 결과를 따로 입력하세요.'}</p>}
 <label>상태 메모<input name="spec" placeholder="치수, 오염, 손상 등"/></label><Attach image={image} set={set}/></>
}
function Camera({x}){
 const [ok,O]=useState('no')
 return <><h3>{x.name} · {x.color}</h3><p>카메라는 면·폴리에스터·데님·울·실크만 구분합니다. 혼용률은 확인할 수 없습니다.</p>
 <label>판독 결과<select name="success" value={ok} onChange={e=>O(e.target.value)}><option value="no">판독 실패 → 직원 직접 검수</option><option value="yes">선별 성공 → 선별 검수</option></select></label>
 {ok==='yes'&&<label>카메라 분류 결과<select name="material" required><option value="">선택</option>{materials.map(t=><option key={t}>{t}</option>)}</select></label>}</>
}
function Inspect({x,image,set}){
 const manual=x.route==='pending'
 const [r,R]=useState(x.source==='지원 외 소재'?'reject':manual?'resale':'fabric'),[mat,M]=useState(x.material)
 const condition=r==='resale'?'온전함':r==='reject'?'부적합':'가공 가능'
 return <>
 <div className="row">{x.photo&&<Photo item={x} cls="mini"/>}<div><b>{x.name} · {x.color}</b><p>{x.source} · {x.brand} {x.material}</p></div></div>
 <label>검수 결과와 활용처<select name="route" value={r} onChange={e=>R(e.target.value)}>{(x.source==='지원 외 소재'?['reject']:manual?['resale','custom','reject']:[...selected,'reject']).map(t=><option key={t} value={t}>{t==='resale'?'온전함 → ':t==='custom'?'가공 가능 → ':''}{routeName(t)}</option>)}</select></label>
 <p className="info">{routes[r][3]}</p>
 <div className="two"><label>관리명 또는 상품명<input name="name" defaultValue={x.name} required/></label>{r!=='reject'&&<label>소재 분류<select name="material" required value={mat} onChange={e=>M(e.target.value)}><option value="">직원이 확인한 소재 선택</option>{materials.map(t=><option key={t}>{t}</option>)}</select></label>}</div>
 {grade(r,mat)&&<b>{grade(r,mat)}</b>}
 <label>{r==='reject'?'제외 사유':'치수·규격·검수 내용'}<textarea rows="2" name="spec" defaultValue={x.spec} required/></label>
 {!['custom','reject'].includes(r)&&<div className="two">
 <label>판매 단가 (원/{x.sale?.mode==='size'&&r==='fabric'?'m²':routes[r][2]})<input type="number" name="price" min="1" required/></label>
 <label>판매 수량 ({routes[r][2]})<input type="number" name="stock" min="1" required defaultValue="1" readOnly={r==='resale'}/></label></div>}
 {r==='custom'&&<FabricFields key={mat} x={{...x,material:mat}} optional/>}
 {x.sale?.mode==='size'&&r==='fabric'&&<div className="two"><label>실측 가로(cm)<input name="width" type="number" min="10" max={x.sale.width} defaultValue={x.sale.width} required/></label><label>실측 세로(cm)<input name="height" type="number" min="10" max={x.sale.height} defaultValue={x.sale.height} required/></label></div>}
 <Attach image={image} set={set}/>
 <input type="hidden" name="inspection" value={condition}/>
 <label className="check" key={r}><input type="checkbox" name="checked" required/>직접 검수 완료 · {condition}{!['custom','reject'].includes(r)?' · 상품 공개 동의':''}</label></>
}
function Order({x,data}){
 const steps=pipeline(x.route),next=steps[steps.indexOf(x.stage)+1]
 const assigned=data.items.find(i=>i.id===x.itemId)

 const [reject,R]=useState(false)
 return <>
 <div className="between"><h3>{x.title}</h3><span className="tag">{x.stage}</span></div>
 <p>{x.memberKind==='business'?'기업 회원 · ':x.memberKind==='personal'?'개인 회원 · ':'비회원 · '}{x.id} · {fmt(x.created)}<br/>{x.customer} · {x.phone}<br/>{quantityLabel(x,x.qty)} · {money(x.total)}</p>
 {x.photo&&<a href={'/api/image?id='+x.photo} target="_blank" rel="noreferrer"><Photo item={x} cls="requestPic"/></a>}
 <RequestDetails order={x}/>
 {assigned&&<p>배정 재고 · {assigned.name} ({short(assigned.id)})</p>}
 {x.reply&&<p className="pre">안내 내용 · {x.reply}</p>}
 {['접수','견적 제안'].includes(x.stage)&&<label className="check"><input type="checkbox" name="decline" checked={reject} onChange={e=>R(e.target.checked)}/>진행 불가로 접수 취소</label>}
 {x.stage==='완료'&&<><label>주문 직접비 합계 (원)<input name="cost" type="number" required min="0" max="1000000000000" defaultValue={x.cost??''} placeholder="원재료비, 제작비, 포장비 등"/></label><button className="primary">직접비 저장</button></>}
 {reject?<label>취소 사유<input name="reply" required/></label>:<>
 {next==='견적 제안'&&<>
 {x.route==='custom'&&<Assignment order={x} items={data.items}/>}
 <label>최종 견적 총액 (원)<input type="number" name="total" min="1" required defaultValue={x.total||x.plan?.price.total||''}/></label>
 <label>고객에게 보낼 내용<textarea required name="reply" placeholder="제작 가능 범위, 일정과 비용 안내" maxLength={500}/></label></>}
 {x.stage==='견적 제안'&&<p className="info">고객의 견적 승인을 기다리고 있습니다.</p>}
 {x.stage==='기존 계약 확인'&&<p className="info">이전 버전의 계약입니다. 신규 판매로 자동 전환하지 않습니다. 담당자가 별도로 처리하세요.</p>}</>}
 {(reject||(next&&x.stage!=='견적 제안'&&x.stage!=='취소'))&&<button className="primary">{reject?'접수 취소':next+' 처리'}<ArrowRight size={17}/></button>}</>
}
const editors={measure:[FabricFields,'원단 실측 등록'],bin:[Bin,'수거함 관리'],batch:[Batch,'수거 기록'],intake:[Intake,'의류 등록'],camera:[Camera,'카메라 결과 입력'],inspect:[Inspect,'직원 검수'],advance:[Order,'주문 처리']}
export function Staff({refresh}){
 const [data,D]=useState(),[tab,T]=useState(4),[editor,E]=useState(),[image,S]=useState(''),[filter,F]=useState(''),[busy,run]=useAction()
 const load=async()=>{try{D(await api('manage'))}catch(e){await refresh();notify(e.message)}}
 useEffect(()=>{load()},[])
 if(!data)return <p>불러오는 중…</p>
 const {bins,batches,items,orders}=data
 const waiting=items.filter(i=>queue.includes(i.route)),stock=items.filter(i=>!queue.includes(i.route)),active=orders.filter(x=>!['취소','완료'].includes(x.stage))
 const counts=[bins.filter(i=>i.active).length,batches.reduce((a,b)=>a+b.qty,0),waiting.length,active.length]
 const open=(type,x)=>{S('');E({type,x})}
 const [Edit,title]=editor?editors[editor.type]:[]
 const switchTab=(t,f='')=>{T(t);F(f)}
 const submit=e=>{const b=values(e);run(async()=>{
 const {type,x}=editor
 await api(b.decline?'decline':type==='advance'&&x.stage==='완료'?'cost':type,{...b,image,id:x?.id,stage:x?.stage,success:b.success==='yes',active:!!b.active,checked:!!b.checked,fabricConfirmed:!!b.fabricConfirmed})
 E(null);notify('저장했습니다.');await load();if(type==='intake'||type==='camera')switchTab(1);if(type==='inspect')switchTab(2)
 })}
 const rows=[bins,waiting,stock,orders,[],[]][tab].filter(x=>!filter||[x.route,x.stage].includes(filter))
 const options=[[],queue,[...selected,'resale','custom','reject'],[...new Set(orders.map(x=>x.stage))],[],[]][tab]
 return <>
 <Head title="운영 관리" sub={data.db+' · '+(data.demo?'시연 데이터 포함':'실제 운영 데이터')}><div className="row"><button className="soft" onClick={load}><RefreshCw size={16}/>새로고침</button><button className="soft" onClick={()=>run(async()=>{await api('logout');await refresh()})}><LogOut size={16}/>로그아웃</button></div></Head>
 <div className="stats">{['운영 수거함','누적 수거 (벌)','검수·판독 대기','진행 중 주문'].map((n,i)=><button key={n} onClick={()=>switchTab([0,0,1,3][i])}><span>{n}</span><strong>{counts[i]}</strong></button>)}</div>
 <div className="filters"><button className={tab===4?'active':''} onClick={()=>switchTab(4)}>사업 현황</button>{['수거함 · 입고','분류 · 검수','활용처 · 재고','주문 · 제작'].map((n,i)=><button key={n} className={tab===i?'active':''} onClick={()=>switchTab(i)}>{n}</button>)}<button className={tab===5?'active':''} onClick={()=>switchTab(5)}>방문 수거</button></div>
 {tab===4?<Dashboard data={data} open={switchTab}/>:tab===5?<PickupAdmin data={data} load={load} openIntake={key=>{const batch=batches.find(b=>b.id===key);if(!batch||!left(data,batch))return notify('이 수거분의 의류가 이미 모두 등록되었습니다.');switchTab(1);open('intake',batch)}}/>:<><div className="between toolbar"><h2>{['수거함 목록','검수 대기','활용 재고','주문 접수 내역'][tab]}</h2>
 <div className="row">{tab>0&&<select value={filter} onChange={e=>F(e.target.value)}><option value="">전체 보기</option>{options.map(r=><option value={r} key={r}>{routeName(r)||r}</option>)}</select>}
 {tab===0&&<button className="primary" onClick={()=>open('bin')}><Plus size={16}/>수거함 등록</button>}
 {tab===1&&<button className="primary" onClick={()=>batches.some(b=>left(data,b))?open('intake'):notify('수거 기록을 먼저 추가하세요.')}><Plus size={16}/>의류 등록</button>}</div></div>
 {tab===2&&<p>확인된 5가지 소재만 판매·제작에 사용하며, 미확인·부적합 의류는 검수하거나 제외합니다.</p>}
 {tab===2&&<div className="allocation">{[...selected,'resale','custom'].map(r=><button key={r} className={filter===r?'chosen':''} onClick={()=>F(filter===r?'':r)}>{routeName(r)}<b>{stockTotal(stock,r)}</b></button>)}</div>}
 {tab===2&&routes[filter]&&<p className="info">{routes[filter][3]}</p>}
 {tab===3&&<p>완료 주문 합계 · {money(orders.reduce((a,x)=>a+(x.stage==='완료'?x.total:0),0))} (실결제와 별도)</p>}
 <div className="list">{!rows.length&&<p className="empty">해당 내역이 없습니다.</p>}
 {rows.map(x=><div key={x.id} className="record">
 {tab===0?<><div><b>{x.name} · {x.active?'운영 중':'중지'}</b><p>{x.address} · 다음 수거 {x.planned||'미정'}</p></div><div className="row"><button className="soft" onClick={()=>open('bin',x)}>수정</button>{!!x.active&&<button className="soft blue" onClick={()=>open('batch',x)}>수거 기록</button>}</div></>:
 tab===3?<><div><b>{x.title} · {x.customer}</b><p>{x.id} · {fmt(x.created)} · {money(x.total)}</p></div><div className="row">{x.stage==='완료'&&<span className="dim">{x.cost==null?'직접비 미입력':'직접비 '+money(x.cost)}</span>}<span className="tag">{x.stage}</span><button className="soft" onClick={()=>open('advance',x)}>상세 처리</button></div></>:
 <><div><b>{x.name} · {short(x.id)}</b><p>{x.source} · {x.color} · {x.material||'판독 전'} {grade(x.route,x.material)} {x.batchId?'· 수거분 '+short(x.batchId):''}</p>{tab===2&&<p>{x.spec} · {x.inspection} · {x.route==='custom'?(x.cmW?[x.fabric,x.shade,x.cmW+' × '+x.cmH+' cm',x.quality].join(' · '):'실측 미등록'):money(x.price)+' / '+priceUnit(x)}</p>}</div><div className="row"><span className="tag">{routeName(x.route)}</span>{tab===1?<button className="soft" onClick={()=>open(x.route==='camera'?'camera':'inspect',x)}>{x.route==='camera'?'결과 입력':'검수하기'}</button>:<><b>잔여 {quantityLabel(x,x.stock)}</b>{x.route==='custom'&&x.stock>0&&<button className="soft" onClick={()=>open('measure',x)}>{x.cmW?'실측 수정':'실측 등록'}</button>}</>}</div></>}
 </div>)}</div>
 {tab===0&&<><h2 className="toolbar">수거 이력</h2><div className="list">{!batches.length&&<p>운영 중인 수거함에서 수거 기록을 추가하세요.</p>}{batches.map(b=><div className="record" key={b.id}><div><b>{binName(data,b.binId)} · {short(b.id)}</b><p>{b.day} · {b.weight}kg · 총 {b.qty}벌 · 미등록 {left(data,b)}벌</p></div><button className="soft" disabled={!left(data,b)} onClick={()=>open('intake',b)}>의류 등록</button></div>)}</div></>}
 </>}
 {editor&&<Modal title={title} close={()=>E(null)}><form className="form" onSubmit={submit}><fieldset disabled={busy}><Edit x={editor.x} data={data} image={image} set={S}/>{editor.type!=='advance'&&<Action busy={busy}>저장하기</Action>}</fieldset></form></Modal>}</>
}

