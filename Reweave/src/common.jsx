import {photoData} from './phone.js'
import React,{useState,useEffect} from 'react'
import {X,Upload,Shirt,LoaderCircle} from 'lucide-react'
import {routes} from '../model.mjs'
import {PlanSummary} from './Fitting'
import {orderPalette} from './colors.mjs'

export function ColorSummary({palette,help=false}){
 if(!palette)return null
 return <div className="palette" aria-label="제작 색상" aria-live="polite">
  <b>주색</b><span><i style={{backgroundColor:palette.base.hex}}/>{palette.base.label}</span>
  {palette.accents.length>0&&<><b>포인트</b>{palette.accents.map(c=><span key={c.label}><i style={{backgroundColor:c.hex}}/>{c.label}</span>)}</>}
  {help&&<small>{palette.conflict?'선택한 기본 색상이 우선이에요. 다른 색을 원하면 기본 색상을 바꿔 주세요.':'기본 색상은 몸판에, 다른 색은 요청한 주머니·끈·장식 등의 위치에 적용합니다.'}</small>}
 </div>
}

export function RequestDetails({order}){
 const palette=order.route==='custom'?orderPalette(order.details):null
 return <><ColorSummary palette={palette}/>{order.plan&&<PlanSummary plan={order.plan}/>}<div className="pre spec">{order.details||'요청 사항 없음'}</div></>
}
export const money=x=>Number(x).toLocaleString('ko-KR')+'원'
export const day=()=>new Date(Date.now()+32400000).toISOString().slice(0,10)
export const fmt=t=>new Date(Number(t)).toLocaleString('ko-KR',{dateStyle:'short',timeStyle:'short'})
export const values=e=>{e.preventDefault();return Object.fromEntries(new FormData(e.currentTarget))}
export const go=page=>{location.hash=page;window.scrollTo(0,0)}
export const notify=message=>window.dispatchEvent(new CustomEvent('notice',{detail:message}))
let currentUser
export async function api(name,body={}){
 const res=await fetch('/api/'+name,{method:'POST',headers:{'Content-Type':'application/json',...(currentUser?{'X-Reweave-User':currentUser}:{})},body:JSON.stringify(body)})
 const result=await res.json()
 if(!res.ok)throw new Error(result.error)
 if(['signin','signup','login','logout'].includes(name))localStorage.setItem('rw-session',String(Date.now()))
 if(name==='home')currentUser=result.staff?'staff':result.member?.id||'guest'
 return result
}
export function useAction(){
 const [busy,set]=useState(false)
 async function run(fn){
  if(busy)return
  set(true)
  try{await fn()}catch(e){notify(e.message)}finally{set(false)}
 }
 return [busy,run]
}
export function Action({busy,children,...props}){return <button className="primary" disabled={busy} {...props}>{busy?<><LoaderCircle className="spin"/>처리 중</>:children}</button>}
export function Modal({title,close,children,wide}){
 useEffect(()=>{const handler=e=>{if(e.key==='Escape')close()};window.addEventListener('keydown',handler);document.body.classList.add('locked')
 return ()=>{window.removeEventListener('keydown',handler);if(!document.querySelector('.shade'))document.body.classList.remove('locked')}},[])
 return <div className="shade" onMouseDown={e=>{if(e.target===e.currentTarget)close()}}><section role="dialog" aria-modal="true" aria-label={title} className={'modal '+(wide?'wide':'')}><div className="between"><h2>{title}</h2><button type="button" className="icon" onClick={close} aria-label="닫기"><X/></button></div>{children}</section></div>
}
export function Photo({item,cls=''}){const p=item.photo
 if(!p)return <div className={'photo blank '+cls}><Shirt size={46}/><span>{item.color} · {item.material}</span></div>
 if(/^s[0-5]$/.test(p))return <div role="img" aria-label={item.name} className={'photo crop '+cls} style={{backgroundPosition:[0,50,100][p[1]%3]+'% '+(Number(p[1])<3?50:100)+'%'}}/>
 return <img loading="lazy" className={'photo '+cls} src={'/api/image?id='+p} alt={item.name||'시안'}/>
}
export function UploadField({set,label='사진 첨부'}){
 const [busy,setBusy]=useState(false)
 async function choose(e){
  const file=e.currentTarget.files?.[0]
  e.currentTarget.value=''
  if(!file)return
  setBusy(true)
  try{set(await photoData(file));if(file.size>3000000)notify('사진을 3MB 이하로 줄여 첨부했어요.')}
  catch(err){notify(err.message)}
  finally{setBusy(false)}
 }
 return <label className="upload"><Upload size={17}/>{busy?'사진 변환 중…':label}<input type="file" aria-label={label} disabled={busy} accept="image/jpeg,image/png,image/webp,image/heic,image/heif" onChange={choose}/></label>
}
export function Contact({member}){return <div className="two"><label>이름 또는 업체명<input required name="customer" defaultValue={member?.company||member?.name} maxLength={60} placeholder="신청자 이름"/></label><label>연락처<input type="tel" required name="phone" defaultValue={member?.phone} maxLength={20} placeholder="010-0000-0000"/></label></div>}
export function Head({title,sub,children}){return <div className="between heading"><div><h1>{title}</h1><p>{sub}</p></div>{children}</div>}
export const routeName=r=>routes[r]?.[0]||({camera:'카메라 대기',pending:'비선별 검수',selected:'선별 검수'})[r]
