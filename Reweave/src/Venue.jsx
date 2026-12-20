import React,{useState,useEffect,useMemo,useRef} from 'react'
import {Sparkles,Upload,Download,RefreshCw,ArrowRight,Check,SlidersHorizontal} from 'lucide-react'
import {api,notify,values,Contact,Photo,money,day,Action,useAction} from './common'
import {occasions,moods,settings,swatches,recommend} from './venue.mjs'
import {sampleRoom,layoutFor,compose,loadPhoto,snapshot,productPhoto,references} from './scene.js'
import './venue.css'

const defaults={occasion:'대학 축제',place:'실내',mood:'내추럴',tone:'블루',budget:50000}
const clamp=n=>Math.max(.02,Math.min(.98,n))
const options=values=>values.map(x=><option key={x}>{x}</option>)
const photoURL=img=>img.toDataURL('image/jpeg',.89)
function MediaPicker({setRoom,locked,onPending}){
 const [video,V]=useState(''),player=useRef(),[ready,R]=useState(false),[busy,run]=useAction()
 useEffect(()=>{onPending(Boolean(video||busy))},[video,busy,onPending])
 useEffect(()=>()=>{if(video)URL.revokeObjectURL(video)},[video])
 const load=e=>{
  const file=e.target.files?.[0];e.target.value=''
  if(!file)return
  run(async()=>{
   if(file.type.startsWith('video/')){
    R(false);V(URL.createObjectURL(file));return
   }
   V('')
   if(!/^image\/(png|jpeg|webp)$/.test(file.type))throw Error('JPG, PNG, WebP 사진이나 브라우저에서 재생 가능한 영상을 선택하세요.')
   const url=URL.createObjectURL(file)
   try{setRoom(snapshot(await loadPhoto(url)),'사진')}catch{notify('사진을 읽을 수 없어요. JPG 또는 PNG로 다시 시도하세요.')}
   finally{URL.revokeObjectURL(url)}
  })
 }
 return <>
 <div className="venueUpload"><label className="primary"><Upload size={16}/>{busy?'사진 처리 중':'사진·영상 선택'}<input type="file" disabled={locked||busy} accept="image/jpeg,image/png,image/webp,video/*" onChange={load}/></label>
 <span>영상은 기기에서 원하는 장면만 캡처해요.</span></div>
 {video&&<div className="clipPicker">
 <video src={video} controls playsInline muted preload="auto" ref={player} onLoadedData={()=>R(true)} onSeeking={()=>R(false)} onSeeked={()=>R(true)} onError={()=>{notify('영상을 재생할 수 없어요. 다른 영상이나 사진을 선택하세요.');V('')}}/>
 <div className="between"><button type="button" className="soft" onClick={()=>V('')}>닫기</button>
 <button type="button" disabled={!ready||locked} className="primary" onClick={()=>run(async()=>{
  const v=player.current;v.pause()
  if(v.readyState<2||v.seeking)throw Error('장면을 불러오는 중이에요.')
  setRoom(snapshot(v),'영상 '+v.currentTime.toFixed(1)+'초');V('')
 })}>현재 장면 사용</button></div></div>}
 </>
}

export function Venue({data,done,refresh,initialId}){
 const [pending,setPending]=useState(false),preview=useRef(null)
 const [pref,P]=useState(defaults),[room,B]=useState(sampleRoom),[source,S]=useState('예시 공간')
 const [poses,T]=useState({}),[focus,F]=useState(''),[split,L]=useState(0),[ai,A]=useState(''),[consent,C]=useState(false)
 const [busy,run]=useAction(),[pics,H]=useState({}),drag=useRef(null)
 const stock=useMemo(()=>data.items.filter(x=>x.route==='event'&&x.stock>0),[data.items])
 const [ids,I]=useState(()=>stock.some(x=>x.id===initialId)?[initialId]:recommend(stock,defaults))
 const chosen=ids.map(id=>stock.find(x=>x.id===id)).filter(Boolean)
 const active=chosen.find(x=>x.id===focus)||chosen[0]
 const pose=active&&(poses[active.id]||layoutFor(active))
 const total=chosen.reduce((n,x)=>n+x.price,0)
 const budget=Number(pref.budget),over=total>budget,validBudget=Number.isInteger(budget)&&budget>0&&budget<=1e9
 const ok=!pending&&chosen.length>0&&!over&&validBudget&&ids.length===chosen.length
 const products=chosen.map(x=>({id:x.id,price:x.price}))
 const signature=JSON.stringify([pref,products,poses])
 const rendered=ai?.signature===signature?ai.url:''
 const original=useMemo(()=>photoURL(room),[room])
 const guide=useMemo(()=>compose(room,chosen,poses,pref,pics),[room,signature,pics])
 const result=useMemo(()=>rendered||photoURL(guide),[rendered,guide])
 useEffect(()=>{
  let alive=true
  Promise.all(stock.map(async x=>[x.id,await productPhoto(x).catch(()=>null)])).then(rows=>{if(alive)H(Object.fromEntries(rows))})
  return ()=>{alive=false}
 },[stock])
 const clear=()=>{L(0);A(null)}
 const replace=(image,name)=>{B(image);S(name);C(false);T({});clear()}
 const change=(k,value)=>{P({...pref,[k]:value});clear()}
 const auto=()=>{const next=recommend(stock,pref);I(next);F(next[0]);clear();notify(next.length?'예산 안에서 '+next.length+'종을 골랐어요.':'예산 안에 구매할 수 있는 상품이 없어요.')}
 const toggle=x=>{
  if(ids.includes(x.id))I(ids.filter(i=>i!==x.id))
  else{if(ids.length>=4)return notify('한 시안에 최대 4종까지 선택할 수 있어요.');I([...ids,x.id]);F(x.id)}
  clear()
 }
 const move=patch=>{if(!active||busy)return;T({...poses,[active.id]:{...pose,...patch}});clear()}
 const pointer=e=>{
  if(!drag.current||!active||busy||rendered)return
  const r=e.currentTarget.getBoundingClientRect(),p=drag.current
  move({left:clamp(p.left+(e.clientX-p.x)/r.width),top:clamp(p.top+(e.clientY-p.y)/r.height)})
 }
 const make=()=>run(async()=>{
  const frames=references(room,guide,chosen,pics)
  const ratio=room.width/room.height
  const {image}=await api('styleVenue',{...pref,products,frames,ratio,consent})
  const img=await loadPhoto(image)
  A({signature,url:photoURL(snapshot(img))});L(0)
  preview.current?.scrollIntoView({block:'center',behavior:'smooth'})
 })
 const submit=e=>{
  const details=values(e)
  run(async()=>{
   if(!ok||source==='예시 공간')return notify('촬영한 사진 또는 영상 장면과 판매 상품을 선택해 주세요.')
   const order=await api('bookVenue',{...details,...pref,products,ai:Boolean(rendered),image:result})
   await done(order)
  })
 }
 return <div className="venue">
 <div className="between heading"><div><h1>AI 공간 스타일링</h1><p>행사장 사진 위에 판매 상품을 배치하고 설치 전후를 비교해 보세요.</p></div>
 <button className="soft" disabled={busy} onClick={()=>run(async()=>{await refresh();notify('판매 가능 재고를 확인했어요.')})}><RefreshCw size={16}/>재고 새로고침</button></div>
 <div className="venueColumns">
 <section className="canvasPane">
 <MediaPicker setRoom={replace} locked={busy} onPending={setPending}/>
 <div className="roomBox" ref={preview}>
 <div className={'sceneView'+(rendered?' isAI':'')} style={{aspectRatio:room.width+'/'+room.height,width:'min(100%, '+(Math.min(620,innerHeight*.66)*room.width/room.height)+'px)'}}
 onPointerDown={e=>{if(busy||!active||rendered||split)return;drag.current={...pose,x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}}
 onPointerMove={pointer} onLostPointerCapture={()=>{drag.current=null}}>
 <img src={result} alt="설치 예상 시안" draggable={false}/>
 <img src={original} alt="설치 전 공간" draggable={false} style={{clipPath:'inset(0 '+(100-split)+'% 0 0)'}}/>
 {split>0&&split<100&&<span className="splitMark" style={{left:split+'%'}}/>}
 </div><span className="sceneBadge">{source} · {split===100?'설치 전':rendered?'AI 합성':'직접 배치'}</span>
 </div>
 <div className="compare"><button onClick={()=>L(100)}>설치 전</button><input aria-label="설치 전후 비교" type="range" min="0" max="100" value={100-split} onChange={e=>L(100-Number(e.target.value))}/><button onClick={()=>L(0)}>설치 후</button></div>
 {active&&!rendered&&<fieldset className="positioner" disabled={busy}>
 <div className="between"><b><SlidersHorizontal size={16}/> 배치 편집</b><button onClick={()=>move(layoutFor(active))}>위치 초기화</button></div>
 <select aria-label="배치할 상품" value={active.id} onChange={e=>{F(e.target.value);L(0)}}>{chosen.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select>
 <div className="two"><label>크기<input type="range" min=".06" max="1.2" step=".01" value={pose.scale} onChange={e=>move({scale:Number(e.target.value)})}/></label>
 <label>회전<input type="range" min="-180" max="180" value={pose.angle} onChange={e=>move({angle:Number(e.target.value)})}/></label></div>
 <p>설치 후 화면을 드래그하면 선택한 장식이 움직여요. 제품 형태와 크기는 예시입니다.</p>
 </fieldset>}
 <div className="between venueSave">{rendered?<button className="soft" disabled={busy} onClick={clear}>직접 배치로 돌아가기</button>:<span>실제 설치 전 치수와 고정 위치를 확인하세요.</span>}
 <a href={result} download="Reweave-event.jpg" className="soft"><Download size={16}/>시안 저장</a></div>
 </section>
 <section className="venueSide">
 <fieldset disabled={busy}><h2>행사 조건</h2>
 <div className="two">{[['occasion','행사 종류',Object.keys(occasions)],['place','장소',settings],['mood','분위기',Object.keys(moods)],['tone','주요 색상',Object.keys(swatches)]].map(([k,label,vals])=><label key={k}>{label}<select value={pref[k]} onChange={e=>change(k,e.target.value)}>{options(vals)}</select></label>)}</div>
 <div className="budgetLine"><label>구매 예산 (원)<input type="number" min="1" max="1000000000" value={pref.budget} onChange={e=>change('budget',e.target.value)}/></label>
 <button className="soft blue" disabled={!validBudget} onClick={auto}>예산에 맞춰 추천</button></div>
 <div className="between"><h2>판매 상품</h2><span className="tag">{chosen.length}종 선택</span></div>
 <div className="venueStock">{stock.map(x=><button key={x.id} aria-pressed={ids.includes(x.id)} onClick={()=>toggle(x)}>
 <Photo item={x}/><span><b>{x.name}</b><small>{x.spec.split(' · ')[0]} · 1세트</small></span><strong>{money(x.price)}</strong><i>{ids.includes(x.id)&&<Check size={13}/>}</i></button>)}</div>
 {!stock.length&&<p>현재 구매 가능한 상품이 없습니다.</p>}
 {ids.length!==chosen.length&&<p role="alert">예약된 제품이 있어요. 추천을 다시 눌러 주세요.</p>}
 <div className="venueSum"><div className="between"><b>예상 구매 금액</b><strong>{money(total)}</strong></div>
 <p className={over?'over':''}>{!validBudget?'예산을 입력하세요.':over?'예산보다 '+money(total-budget)+' 초과했어요.':'남은 예산 '+money(budget-total)} · 운송·설치비 별도</p></div>
 <p>행사 조건과 예산에 따라 재고에서 추천합니다. 각 상품 1세트의 판매 금액이며 배송·설치 비용은 별도입니다.</p>
 {data.ai?<><label className="check"><input type="checkbox" checked={consent} onChange={e=>C(e.target.checked)}/>AI 합성 시 선택한 장면·배치도·상품 이미지와 행사 설정을 Cloudflare로 보내는 데 동의합니다.</label>
 <Action type="button" busy={busy} disabled={busy||!ok||!consent} onClick={make}><Sparkles size={17}/>{rendered?'다른 시안 생성':'AI 공간 합성'}</Action>
 <p>얼굴이나 개인정보가 없는 장면을 선택하세요. 생성할 때마다 Cloudflare 사용량이 차감됩니다. 실제 장소와 제품 형태가 달라질 수 있습니다.</p></>:<p className="info">현재 직접 배치 모드입니다. Cloudflare를 설정하면 AI 공간 합성도 사용할 수 있어요.</p>}
 </fieldset>
 </section></div>
 <form className="form eventSubmit" onSubmit={submit}><h2>시안으로 구매 신청</h2>
 <fieldset disabled={busy}>
 <Contact member={data.member}/><label>설치 장소와 요청 사항<input name="notes" maxLength={450} placeholder="예) 학생회관 1층, 오전 10시부터 설치 가능"/></label>
 <p>{pending?'사진을 불러오거나 영상에서 장면을 선택한 후 신청해 주세요.':source==='예시 공간'?'직접 촬영한 장소 사진이나 영상 장면을 선택하면 신청할 수 있어요.':'설치 후 시안과 선택한 상품, 연락처가 직원에게 전달되고 각 상품 1세트가 예약됩니다.'}</p>
 <Action busy={busy} disabled={busy||source==='예시 공간'||!ok}>{money(total)} · 구매 신청 <ArrowRight size={17}/></Action></fieldset></form>
 </div>
}

