import {lineTotal,quantityLabel,priceUnit,fabricPolicy} from '../fabric-pricing.mjs'
import React,{useState} from 'react'
import {UserRound,ShoppingCart,Heart,BriefcaseBusiness,Package,Sparkles,LogOut,Trash,ArrowRight,Truck} from 'lucide-react'
import {api,useAction,Action,values,Head,notify,go,Photo,money,fmt,Modal,routeName} from './common'
import {routes,quoteRoutes} from '../model.mjs'

function Fields({kind,member}){
 return <>
 {kind==='business'&&<label>업체명<input required name="company" autoComplete="organization" maxLength="60" defaultValue={member?.company}/></label>}
 <div className="two"><label>{kind==='business'?'담당자 이름':'이름'}<input required name="name" autoComplete="name" maxLength="60" defaultValue={member?.name}/></label>
 <label>연락처<input required type="tel" name="phone" autoComplete="tel" placeholder="010-0000-0000" maxLength="20" defaultValue={member?.phone}/></label></div>
 </>
}
export function Login({refresh,staff,complete}){
 const [join,J]=useState(false),[kind,K]=useState('personal'),[busy,run]=useAction()
 const submit=e=>{const b=values(e);run(async()=>{
  if(join&&b.password!==b.confirm)return notify('두 비밀번호가 다릅니다.')
  delete b.confirm
  await api(join?'signup':'signin',{...b,kind})
  await refresh()
  complete?.()
  notify(join?'가입이 완료되었습니다.':'로그인했습니다.')
 })}
 return <div className="loginbox">
 <h2>{join?'회원가입':'회원 로그인'}</h2>
 <p>{staff?'회원으로 로그인하면 직원 세션이 종료됩니다.':'내 시안과 신청 내역을 한곳에서 관리하세요.'}</p>
 <form className="form" onSubmit={submit}>
 {join&&<><div className="roles">{[['personal','개인 회원',UserRound],['business','기업 회원',BriefcaseBusiness]].map(([id,name,Icon])=><button key={id} type="button" aria-pressed={kind===id} onClick={()=>K(id)}><Icon size={18}/>{name}</button>)}</div>
 <Fields kind={kind}/></>}
 <label>이메일<input type="email" required autoComplete="username" name="email" maxLength="190" placeholder="name@example.com"/></label>
 <label>비밀번호<input type="password" required name="password" minLength="8" maxLength="128" autoComplete={join?'new-password':'current-password'} placeholder="8자 이상"/></label>
 {join&&<label>비밀번호 확인<input type="password" name="confirm" required minLength="8" maxLength="128" autoComplete="new-password"/></label>}
 <Action busy={busy}>{join?'가입하고 시작하기':'로그인'}</Action>
 </form>
 <div className="joinline">{join?'이미 계정이 있으세요?':'처음 방문하셨나요?'} <button disabled={busy} onClick={()=>J(!join)}>{join?'로그인':'회원가입'}</button></div>
 </div>
}

function Empty({text,studio}){
 return <div className="empty pane">{text}<a className="soft" href={studio?'#studio':'#market'}>{studio?'디자인하러 가기':'마켓 둘러보기'}<ArrowRight size={16}/></a></div>
}
export function Members({data,page,refresh,Product,Lookup,done,toggle,restore}){
 const m=data.member
 const [busy,run]=useAction(),[item,I]=useState(),[order,O]=useState(),[edit,E]=useState(false),[supply,B]=useState(false)
 if(!m)return <div className="narrow pane"><Login refresh={refresh} staff={data.staff}/></div>
 const biz=m.kind==='business',active=m.orders.filter(x=>x.stage==='견적 제안').length
 const tabs=[['account','주문 내역',m.orders,Package],['designs','시안 보관함',m.designs,Sparkles],['cart','장바구니',m.cart,ShoppingCart],['favorites','찜한 상품',m.favorites,Heart]]
 const [,title,list]=tabs.find(x=>x[0]===page)
 const cart=page==='cart',shop=cart||page==='favorites'
 const qty=(x,n)=>run(async()=>{await api('cart',{id:x.id,qty:n,width:x.width,height:x.height});await refresh()})
 const visible=supply?list.filter(x=>routes[x.route][1]==='기업 공급'):list
 return <>
 <Head title="마이페이지" sub={m.email}><div className="row"><a className="soft blue" href="#pickup"><Truck size={16}/>방문 수거 {data.pickups?.length||0}건</a><button className="soft" onClick={()=>E(true)}>내 정보 수정</button>
 <button className="soft" onClick={()=>run(async()=>{await api('logout');await refresh();go('market')})}><LogOut size={16}/>로그아웃</button></div></Head>
 <div className="identity between"><div className="row"><span className="avatar">{biz?<BriefcaseBusiness/>:<UserRound/>}</span><div><h2>{m.company||m.name}</h2><p>{biz?'기업 회원 · 담당자 '+m.name:'개인 회원'} · {m.phone}</p></div></div>
 {active>0?<a href="#account">승인 대기 견적 {active}건 <ArrowRight size={16}/></a>:<a href={biz?'#supply':'#studio'}>{biz?'기업 공급 상품 보기':'새 디자인 만들기'}<ArrowRight size={16}/></a>}</div>
 <div className="mytabs">{tabs.map(([key,name,items,Icon])=><a key={key} href={'#'+key} aria-current={page===key?'page':undefined}><Icon size={17}/>{name}<b>{items.length}</b></a>)}</div>
 <div className="between"><h2>{title}</h2>{page==='account'&&<div className="row">{biz&&<label className="check"><input type="checkbox" checked={supply} onChange={()=>B(!supply)}/>기업 공급만</label>}<button className="soft" onClick={()=>run(refresh)}>새로고침</button></div>}</div>
 {!visible.length?<Empty text={page==='account'?'신청 내역이 없습니다.':title+'에 담긴 항목이 없습니다.'} studio={page==='designs'}/>:
 page==='designs'?<div className="grid librarygrid">{list.map(d=><article key={d.id}><button className="card" onClick={()=>run(()=>restore(d.id))}><Photo item={d}/><span className="category">{d.source} · {fmt(d.created)}</span><h3>{d.tone} {d.kind}</h3><p>{d.prompt}</p></button><div className="between"><button className="soft blue" disabled={busy} onClick={()=>run(()=>restore(d.id))}>시안 열기</button><button className="icon" aria-label="시안 삭제" disabled={busy} onClick={()=>{if(confirm('보관함에서 삭제할까요? 제출한 의뢰는 유지됩니다.'))run(async()=>{await api('removeDesign',{id:d.id});await refresh()})}}><Trash size={18}/></button></div></article>)}</div>:
 <div className="list">{visible.map(x=><div key={x.id} className="record">
 <div className="row lineinfo">{(shop||x.photo)&&<Photo item={x} cls="mini"/>}<div><p className="small">{shop?routeName(x.route):fmt(x.created)+' · '+x.id}</p><h3>{x.name||x.title}</h3><p>{shop?(cart?money(lineTotal(x)):money(x.price)+' / '+priceUnit(x))+(quoteRoutes.includes(x.route)?' 부터':'')+' · 재고 '+quantityLabel(x,x.stock):x.total?money(x.total)+' · '+quantityLabel(x,x.qty):'견적 검토'}</p>{cart&&x.sale&&<p>{x.sale.mode==='size'?x.width+' × '+x.height+' cm · '+x.qty+'장':quantityLabel(x,x.qty)}</p>}</div></div>
 <div className="row">{shop?<>{cart&&x.stock>0&&<div className="stepper"><button aria-label="수량 줄이기" disabled={busy||x.qty<=(x.sale?.mode==='weight'?fabricPolicy.minWeightUnits:1)} onClick={()=>qty(x,Math.min(x.stock,x.qty-1))}>−</button>{x.qty}<button aria-label="수량 늘리기" disabled={busy||x.qty>=x.stock} onClick={()=>qty(x,x.qty+1)}>+</button></div>}
 <button className="soft blue" disabled={!x.stock||x.qty>x.stock||x.sale?.mode==='weight'&&x.stock<fabricPolicy.minWeightUnits} onClick={()=>I(x)}>{!x.stock||x.sale?.mode==='weight'&&x.stock<fabricPolicy.minWeightUnits?'품절':x.qty>x.stock?'수량 확인':cart?'신청하기':'상품 보기'}</button>
 <button className="icon" aria-label={title+'에서 삭제'} disabled={busy} onClick={()=>cart?qty(x,0):toggle(x.id)}><Trash size={18}/></button></>:
 <><span className="tag">{x.stage}</span><button className="soft" onClick={()=>O(x.id)}>{x.stage==='견적 제안'?'견적 확인':'상세 보기'}</button></>}</div>
 </div>)}</div>}
 {cart&&!!list.length&&<div className="between pane"><p>상품별로 신청하면 재고가 배정됩니다. 견적 상품은 최종 금액이 달라질 수 있어요.</p><b>재고 내 예상 합계　{money(list.reduce((n,x)=>n+(x.stock>=x.qty?lineTotal(x):0),0))}</b></div>}
 {item&&<Product item={item} member={m} close={()=>I(null)} done={async o=>{I(null);await done(o)}} refresh={refresh}/>}
 {order&&<Modal title="주문 상세" close={()=>O(null)}><Lookup refresh={refresh} ownId={order} business={biz}/></Modal>}
 {edit&&<Modal title="내 정보 수정" close={()=>E(false)}><form className="form" onSubmit={e=>{const b=values(e);run(async()=>{await api('profile',b);await refresh();E(false);notify('내 정보를 저장했습니다.')})}}><Fields kind={m.kind} member={m}/><p>수정한 연락처는 다음 신청부터 적용됩니다.</p><Action busy={busy}>저장하기</Action></form></Modal>}
 </>
}
