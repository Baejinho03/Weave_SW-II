import {fabricPolicy,fabricQuote,quantityLabel,priceUnit,startPrice} from '../fabric-pricing.mjs'
import {copyReceipt} from './phone.js'
import React,{useState,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {ShoppingCart,UserRound,Heart,Search,Package,ArrowRight,MapPin,SlidersHorizontal,Sparkles,Check,Copy,LockKeyhole,ChevronDown,Store,BriefcaseBusiness,LayoutGrid} from 'lucide-react'
import {api,notify,go,fmt,day,money,values,Modal,Photo,Action,Contact,useAction,Head,routeName,RequestDetails} from './common'
import {routes,quoteRoutes,grade} from '../model.mjs'
import {materials} from '../materials.mjs'
import {Venue} from './Venue'
import {Pickup} from './Pickup'
import {Studio} from './Studio'
import {Staff} from './Staff'
import {Members,Login} from './Members'
import './style.css'
import './dashboard.css'
import './tailoring.css'
import './market.css'
import './pickup.css'
import './mobile.css'

function Product({item:x,close,done,member,refresh,login}){
 const [qty,Q]=useState(x.sale?.mode==='weight'?Math.max(5,x.qty||1):x.qty||1),[busy,run]=useAction()
 const f=x.sale, [width,W]=useState(x.width||f?.width||1),[height,H]=useState(x.height||f?.height||1)
 const unit=priceUnit(x)
 const quote=f&&fabricQuote(x.price,f.mode,Number(qty),Number(width),Number(height))
 const total=quote?quote.total:x.price*qty
 const quoted=quoteRoutes.includes(x.route)
 return <Modal wide title={routeName(x.route)} close={close}><div className="detail">
 <div><Photo item={x}/><p>{routes[x.route][3]}</p></div>
 <form className="form" onSubmit={e=>{const data=values(e);run(async()=>done(await api('order',{...data,itemId:x.id,qty,width,height,unitPrice:x.price})))}}>
 <h2>{x.name}</h2><div className="spec">{[x.brand,x.material,x.color,grade(x.route,x.material)].filter(Boolean).join(' · ')}<br/>{x.spec}</div>
 <div className="between"><b>{money(x.price)} / {unit}</b><span>재고 {quantityLabel(x,x.stock)}</span></div>
 {f?.mode==='size'&&<div className="two"><label>가로(cm)<input type="number" min="10" max={f.width} required value={width} onChange={e=>W(e.target.value)}/></label><label>세로(cm)<input type="number" min="10" max={f.height} required value={height} onChange={e=>H(e.target.value)}/></label></div>}
 {x.stock>1&&<label>{f?.mode==='weight'?'중량 (100g 단위)':'수량'}<input type="number" min={f?.mode==='weight'?5:1} max={x.stock} required value={qty} onChange={e=>Q(e.target.value)}/></label>}
 {f?.mode==='size'&&<p className="small">주문 1장당 원본 원단 1장을 예약합니다. 배송 처리 시 예상 잔여 원단이 검수 대기 목록에 등록됩니다.</p>}
 {quote&&<p className="small">원단 금액 {money(quote.material)} · 재단비 {money(quote.fee)} · 최소 주문 금액 {money(fabricPolicy.minTotal)} (상품별, 배송비 별도){f.mode==='weight'?' · 최소 500g':''}</p>}
 {routes[x.route][1]==='기업 공급'&&<p className="info">소량 공급 참고가입니다. 소재 등급과 납품 수량을 확인한 뒤 최종 견적을 보내드려요.</p>}
 {x.route==='event'&&<a className="soft blue" href={'#venue?item='+encodeURIComponent(x.id)}><Sparkles size={16}/>공간에 배치해 보기</a>}
 {x.route==='event'&&<p className="info">행사용 제품 구매 금액입니다. 배송·설치 비용은 별도입니다.</p>}
 <Contact member={member}/><label>요청 사항{x.route==='life'?' (필수)':''}<textarea rows="2" name="details" maxLength="850" placeholder={x.route==='life'?'필요한 치수와 용도를 알려 주세요.':'수령 방법, 납품 조건 등'} required={x.route==='life'}/></label>
 <button type="button" className="soft" disabled={busy} onClick={()=>member?run(async()=>{await api('cart',{id:x.id,qty,width,height});await refresh();close();notify('장바구니에 담았습니다.')}):login()}><ShoppingCart size={18}/>{member?.cart.some(y=>y.id===x.id)?'장바구니 수량 변경':'장바구니 담기'}</button>
 <Action busy={busy}>{money(total)} · {quoted?'견적 요청':'주문 신청'}</Action>
 <p className="small">온라인 결제 없이 신청됩니다. {quoted?'견적을 확인한 뒤 승인해 주세요.':'수령 방법과 결제는 담당자가 연락드려요.'}</p>
 </form></div></Modal>
}
function Market({data,done,favs,toggle,only,supply,refresh,login}){
 const [filter,F]=useState(supply?'기업 공급':'전체'),[query,Q]=useState(''),[sort,S]=useState('추천순'),[item,I]=useState(null),[family,Family]=useState('전체'),[mode,Mode]=useState('전체')
 const [limit,L]=useState(24)
 const familyOf=x=>x.sale?.family||x.material
 const items=data.items.filter(x=>(family==='전체'||familyOf(x)===family)&&(filter!=='원단'||mode==='전체'||(x.sale?.mode||'piece')===mode)&&(!only||favs.includes(x.id))&&(filter==='전체'||routes[x.route][1]===filter)&&[x.name,x.material,x.color,x.spec,x.brand,routeName(x.route)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 if(sort==='낮은 가격순')items.sort((a,b)=>a.price-b.price)
 if(sort==='높은 가격순')items.sort((a,b)=>b.price-a.price)
 return <>
 {!only&&<div className="hero"><div className="heroText"><div className="eyebrow"><span/> REWEAVE STUDIO</div><h1>헌 옷에 담는<br/>나만의 디자인</h1><p>수거한 옷이 당신의 아이디어로 다시 태어나요.</p>
 <button className="primary" onClick={()=>go('studio')}><Sparkles size={18}/> AI로 디자인하기 <ArrowRight size={18}/></button></div></div>}
 <div className="between marketheading"><h2>{only?'찜한 상품':'리위브 마켓'}</h2>
 <div className="row tools"><div className="search"><Search size={18}/><input aria-label="상품 검색" placeholder="상품명, 소재 검색" type="search" value={query} onChange={e=>{Q(e.target.value);L(24)}}/></div>
 <div className="sort"><select aria-label="상품 정렬" value={sort} onChange={e=>S(e.target.value)}><option>추천순</option><option>낮은 가격순</option><option>높은 가격순</option></select><ChevronDown size={16}/></div></div></div>
 <div className="filters categories">{['전체','원단','중고 의류','생활용품','원단 키트','행사용 판매','기업 공급'].map(t=><button aria-pressed={filter===t} className={filter===t?'active':''} key={t} onClick={()=>{F(t);Family('전체');Mode('전체');L(24)}}>{t}</button>)}</div>
 {filter==='행사용 판매'&&<div className="venueCall between"><div><h3>내 행사장에 미리 배치해 보세요</h3><p>장소 사진이나 영상 한 장면으로 설치 전후를 비교할 수 있어요.</p></div><a href="#venue" className="primary"><Sparkles size={16}/>AI 공간 스타일링</a></div>}
 {<div className="two textiletools"><label>소재<select value={family} onChange={e=>{Family(e.target.value);L(24)}}>{['전체',...materials].map(v=><option key={v}>{v}</option>)}</select></label>{filter==='원단'&&<label>판매 방식<select value={mode} onChange={e=>{Mode(e.target.value);L(24)}}><option>전체</option><option value="size">규격 재단</option><option value="weight">중량</option><option value="piece">개별 원단</option></select></label>}</div>}
 <div className="between resultcount"><span>총 <b>{items.length}</b>개 상품</span><span>{filter==='원단'?'규격 재단·중량 원단은 상품별 최소 3,000원':filter==='기업 공급'?'표시 단가는 소량 공급 참고가입니다.':filter==='행사용 판매'?'구매 가격 · 운송 및 설치 별도':data.demo?'시연용 상품 · 배송비 별도':''}</span></div>
 <div className="grid marketgrid">{items.slice(0,limit).map(x=><article key={x.id}>
 <button className="card" onClick={()=>I(x)}><Photo item={x}/><span className="category">{routes[x.route][1]}{x.sale?.mode==='size'?' · 규격 재단':x.sale?' · 자투리':quoteRoutes.includes(x.route)?' · 견적':''}</span><h3>{x.name}</h3>
 <span className="cardmeta">{x.photo==='s0'?'45 × 60 cm 3장':x.sale?.mode==='weight'?'최소 500g · 100g씩 추가':x.sale?.mode==='size'?'최대 '+x.sale.width+' × '+x.sale.height+' cm':x.spec.split(' · ')[0]}</span>
 <b>{money(x.price)}</b><span className="marketunit"> / {priceUnit(x)}</span>
 {x.sale&&<small className="floorprice">최소 주문 {money(startPrice(x))}</small>}
 </button>
 <button aria-label={x.name+' 찜하기'} aria-pressed={favs.includes(x.id)} className="heart" onClick={()=>toggle(x.id)}><Heart size={19} fill={favs.includes(x.id)?'#1756df':'none'} color={favs.includes(x.id)?'#1756df':'currentColor'}/></button>
 </article>)}</div>
 {items.length>limit&&<div className="showmore"><button className="soft" onClick={()=>L(limit+24)}>상품 더 보기　{limit} / {items.length}<ChevronDown size={16}/></button></div>}
 {!items.length&&<div className="empty">{only?'조건에 맞는 찜한 상품이 없어요.':'현재 조건에 맞는 상품이 없어요.'}<button className="soft" onClick={()=>{F('전체');Q('');go('market')}}>전체 마켓 보기</button></div>}
 {item&&<Product item={item} done={done} member={data.member} refresh={refresh} login={login} close={()=>I(null)}/>}</>
}
async function quoteFile(id){
 const o=await api('quoteFile',{id})
 const lines=['Reweave  |  기업 견적 내역','','신청 업체   '+o.customer,'접수번호   '+o.id,'신청 상품   '+o.title,'신청 수량   '+o.qty+routes[o.route][2],'제안 총액   '+money(o.total),'진행 상태   '+o.stage,'','담당자 안내',o.reply,'','이 문서는 견적 확인용입니다.']
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\r\n')],{type:'text/plain;charset=utf-8'}))
 a.download='Reweave-'+o.id+'.txt'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}
function Lookup({refresh,ownId,business}){
 const [order,O]=useState(null),[busy,run]=useAction(),[creds,C]=useState(null)
 const lookup=async b=>{const result=await api('lookup',b);C(b);O(result)}
 const change=action=>run(async()=>{await api(action,{...creds,stage:order.stage});await lookup(creds);await refresh()})
 useEffect(()=>{if(ownId)run(()=>lookup({id:ownId}))},[ownId])
 return <div className={ownId?'':'narrow'}>{!ownId&&<><Head title="주문 조회" sub="상품 신청과 맞춤 제작 진행 상황을 확인하세요."/>
 <form className="form pane" onSubmit={e=>{const d=values(e);O(null);run(()=>lookup(d))}}>
 <label>접수번호<input name="id" required defaultValue={localStorage.lastOrder||''} placeholder="접수번호 16자리"/></label>
 <label>신청 시 연락처<input name="phone" type="tel" required placeholder="010-0000-0000"/></label>
 <Action busy={busy}>조회하기</Action></form></>}
 {order&&<section className="pane form"><div className="between"><h2>{order.title}</h2><span className="tag">{order.stage}</span></div>
 <b>{order.total?money(order.total):'견적 검토 중'} · {quantityLabel(order,order.qty)}</b>
 {order.venuePreview?<img src={order.venuePreview} className="venueReceipt" alt="제출한 공간 시안"/>:ownId&&order.photo&&<Photo item={order} cls="requestPic"/>}<RequestDetails order={order}/>
 {order.reply&&<div className="info pre">담당자 안내<br/>{order.reply}</div>}
 {business&&order.reply&&order.stage!=='취소'&&<button className="soft" disabled={busy} onClick={()=>run(()=>quoteFile(order.id))}>기업 견적 내역 저장</button>}
 {order.history.map((x,i)=><div className="between" key={i}><b>{x.stage}</b><span>{fmt(x.stamp)}</span></div>)}
 <div className="row">{order.stage==='견적 제안'&&<Action busy={busy} onClick={()=>change('approve')}>견적 승인</Action>}
 {['접수','견적 제안'].includes(order.stage)&&<button className="soft" disabled={busy} onClick={()=>{if(confirm('신청을 취소할까요?'))change('cancel')}}>신청 취소</button>}</div></section>}
 </div>
}
function Bins({data}){
 const [q,Q]=useState('')
 const bins=data.bins.filter(b=>(b.name+b.address).includes(q.trim()))
 return <><Head title="수거함 찾기" sub="깨끗하고 마른 옷을 가까운 리위브 수거함에 넣어 주세요."/>
 <div className="between pane" style={{marginBottom:22}}><div><h3>직접 방문하기 어려우세요?</h3><p>집에서 옷을 수거할 수 있도록 신청하세요.</p></div><a className="primary" href="#pickup">가정 방문 수거 신청 <ArrowRight size={17}/></a></div>
 {data.demo&&<p className="info">시연용 위치가 포함되어 있습니다. 실제 방문용 주소가 아닙니다.</p>}
 <div className="search"><Search size={18}/><input placeholder="동네 또는 수거함 검색" value={q} onChange={e=>Q(e.target.value)}/></div>
 <div className="bins">{bins.map(b=><section className="pane form" key={b.id}><MapPin color="#1756df"/><h3>{b.name}</h3><span>{b.address}</span><p>다음 수거일 · {b.planned||'미정'}</p></section>)}</div>
 {!bins.length&&<div className="empty">검색된 수거함이 없습니다.</div>}<p>수거한 의류는 상태 확인 후 재판매하거나 원단과 제품으로 재가공합니다.</p></>
}
function App(){
 const [page,Page]=useState(location.hash.slice(1)||'market'),[data,D]=useState(),[notice,N]=useState(''),[receipt,R]=useState(''),[busy,run]=useAction()
 const [auth,A]=useState(false),[draft,S]=useState(null)
 const [local,F]=useState(()=>JSON.parse(localStorage.favorites||'[]'))
 const venuePage=page==='venue'||page.startsWith('venue?')
 const m=data?.member,favs=m?m.favorites.map(x=>x.id):local
 const toggle=id=>{if(m)return run(async()=>{await api('favorite',{id,active:!favs.includes(id)});await refresh()})
 const f=favs.includes(id)?favs.filter(i=>i!==id):[id,...favs];F(f);localStorage.favorites=JSON.stringify(f)}
 async function refresh(){
  const next=await api('home')
  D(next)
  if(!next.member)S(null)
 }
 const restore=async id=>{S(await api('loadDesign',{id}));go('studio')}
 const login=()=>A(true)
 useEffect(()=>{
  const reload=e=>{if(e.key==='rw-session')location.reload()}
  window.addEventListener('storage',reload)
  return ()=>window.removeEventListener('storage',reload)
 },[])
 useEffect(()=>{let timer
 const alert=e=>{N(e.detail);clearTimeout(timer);timer=setTimeout(()=>N(''),4200)}
 const route=()=>{if(location.hash!=='#studio')S(null);A(false);Page(location.hash.slice(1)||'market');window.scrollTo(0,0);refresh().catch(e=>notify(e.message))}
 window.addEventListener('notice',alert);window.addEventListener('hashchange',route);route()
 return ()=>{window.removeEventListener('notice',alert);window.removeEventListener('hashchange',route)}},[])
 async function done({id}){if(!m)localStorage.lastOrder=id;R(id);go(m?'account':'lookup');if(m)await refresh()}
 return <><header><div className="wrap bar">
 <a className="logo" href="#market"><img src="/logo.svg" alt=""/>Reweave</a>
 <nav>{[['market','마켓'],['studio','AI 디자인'],['venue','공간 스타일링'],['bins','수거함 찾기'],['pickup','방문 수거'],['lookup','주문 조회']].map(([p,n])=><a key={p} href={'#'+p} className={p===page||p==='venue'&&venuePage?'current':''}>{n}</a>)}</nav>
 <div className="row right"><a href="#account" className="userlink" aria-label={m?'마이페이지':'로그인'}><UserRound size={20}/><span>{m?'마이페이지':'로그인'}</span></a><a href="#cart" className="icon cartlink" aria-label="장바구니"><ShoppingCart size={21}/>{!!m?.cart.length&&<b>{m.cart.length}</b>}</a><a href="#favorites" className="icon" aria-label="찜한 상품"><Heart size={22} fill={page==='favorites'?'#1756df':'none'}/></a><span className="divider"/><a href="#staff" className="stafflink" aria-label="직원 모드"><LayoutGrid size={16}/><span>직원 모드</span></a></div>
 </div></header>
 <main className="wrap">{!data?<div className="empty">마켓 불러오는 중…<button className="soft" onClick={()=>location.reload()}>다시 연결</button></div>:
 ['account','cart','designs'].includes(page)||page==='favorites'&&m?<Members key={page} data={data} page={page} refresh={refresh} Product={Product} Lookup={Lookup} done={done} toggle={toggle} restore={restore}/>:
 venuePage?<Venue key={page} initialId={new URLSearchParams(page.split('?')[1]).get('item')} data={data} done={done} refresh={refresh}/>:
 page==='pickup'?<Pickup data={data} refresh={refresh}/>:
 page==='studio'?<Studio ai={data.ai} done={done} member={m} refresh={refresh} draft={draft} login={login}/>:page==='bins'?<Bins data={data}/>:page==='lookup'?<>{m&&<div className="between pane"><b>회원으로 신청한 주문은 마이페이지에서 바로 확인할 수 있어요.</b><a href="#account" className="soft blue">내 주문 보기</a></div>}<Lookup refresh={refresh}/></>:page==='staff'?
 data.staff?<Staff refresh={refresh}/>:<div className="narrow"><Head title="직원 로그인" sub="수거함, 검수 재고와 제작 의뢰를 관리합니다."/><form className="form pane" onSubmit={e=>{const b=values(e);run(async()=>{await api('login',b);await refresh()})}}>{m&&<p>직원으로 로그인하면 회원 세션이 종료됩니다.</p>}<label>직원 암호<input name="pin" type="password" required autoFocus placeholder="직원 암호를 입력하세요"/></label><Action busy={busy}><LockKeyhole size={18}/>로그인</Action></form></div>:
 <Market key={page} refresh={refresh} login={login} supply={page==='supply'} data={data} done={done} only={page==='favorites'} favs={favs} toggle={toggle}/>}</main>
 <footer><div className="wrap between"><b>Reweave</b><span>{data?.demo?'시연용 데이터 포함 · 실제 결제 없음':'수거 의류 재판매 · 업사이클링 주문 제작'}</span></div></footer>
 {auth&&<Modal title="리위브 계정" close={()=>A(false)}><Login refresh={refresh} staff={data.staff} complete={()=>A(false)}/></Modal>}
 {receipt&&<Modal title="신청이 접수되었습니다" close={()=>R('')}><p>{m?'마이페이지의 주문 내역에서 진행 상황을 확인하세요.':'접수번호와 신청할 때 사용한 연락처로 진행 상황을 확인하세요.'}</p><div className="between info"><b className="receipt-number">{receipt}</b><button className="icon" aria-label="접수번호 복사" onClick={()=>copyReceipt(receipt,notify)}><Copy size={18}/></button></div><button className="primary full" onClick={()=>R('')}>{m?'주문 내역으로 이동':'주문 조회로 이동'}</button></Modal>}
 {notice&&<div role="status" className="toast">{notice}</div>}</>
}
createRoot(document.getElementById('root')).render(<App/>)
