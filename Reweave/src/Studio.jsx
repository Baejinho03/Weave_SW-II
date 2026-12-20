import React,{useState,useEffect} from 'react'
import {Sparkles,ArrowRight,Download,PenTool} from 'lucide-react'
import {Configure,Recommendations} from './Fitting'
import {defaults,detectMaterial} from './tailoring.mjs'
import {sketch} from './sketch.js'
import {colors,paletteFor,designSummary} from './colors.mjs'
import {analyzeDesign,partLabel} from './design-spec.mjs'
import {api,useAction,Action,values,UploadField,Contact,Head,notify,ColorSummary} from './common'
export function Studio({ai,done,member,refresh,draft,login}){
 const [kind,K]=useState(draft?.kind||'토트백'),[tone,T]=useState(draft?.tone||'블루'),[prompt,P]=useState(draft?.prompt||'데님 조각을 이어 붙이고 앞에 큰 주머니를 달아 주세요.')
 const [preview,S]=useState(draft),[busy,run]=useAction(),[v,V]=useState(1)
 const [options,U]=useState(draft?.options||defaults(kind))
 const [reply,M]=useState(),[selected,C]=useState(''),[counter,Z]=useState(0)
 const [useReference,R]=useState(true)
 const auto=detectMaterial(prompt)
 const spec={kind,tone,width:Number(options.width),height:Number(options.height),level:options.level,material:options.material==='자동'?auto:options.material}
 const valid=[spec.width,spec.height].every(x=>Number.isInteger(x)&&x>=5&&x<=200)
 const key=JSON.stringify(spec)
 const result=reply?.key===key?reply.data:null
 const choice=selected==='manual'?null:result?.matches.find(x=>x.itemId===selected)||result?.matches.find(x=>x.shade===tone)
 const reload=()=>{M(null);Z(n=>n+1)}
 useEffect(()=>{
  if(!valid)return
  let alive=true
  const timer=setTimeout(async()=>{
   try{
    const data=await api('match',JSON.parse(key))
    if(!alive)return
    C(prev=>prev==='manual'||data.matches.some(x=>x.itemId===prev)?prev:'')
    M({key,data})
   }catch(e){if(alive)M({key,error:e.message})}
  },180)
  return ()=>{clearTimeout(timer);alive=false}
 },[key,counter])
 function adjust(field,value){
  if(field==='material')C('')
  U(old=>({...old,[field]:value}));if(['width','height','material'].includes(field)&&preview?.source!=='직접 첨부')S(null);else if(preview?.saved)S({...preview,saved:false})
 }
 const palette=paletteFor(prompt,tone)
 const designInput={kind,tone,description:prompt,material:spec.material,width:spec.width,height:spec.height}
 const design=analyzeDesign(designInput)
 const reference=ai&&useReference&&design.referenceEligible
 const brief=designSummary(kind,prompt,palette)
 const set=(image,source)=>S({image,source,brief,kind})
 const make=online=>run(async()=>{if(!prompt.trim())return notify('원하는 디자인을 적어 주세요.')
 if(online){
  if(!valid)return notify('완성 치수는 5~200 cm 사이의 정수로 입력하세요.')
  const layout=reference?sketch(kind,prompt,palette,0,480,design):null
  set((await api('generate',{...designInput,...(layout?{reference:layout,referenceConsent:true}:{})})).image,'AI 생성')
 }else{set(sketch(kind,prompt,palette,v,800,design),'간편 시안');V(v+1)}})
 const change=fn=>e=>{fn(e.target.value);if(fn===K)U(defaults(e.target.value));C('');if(preview?.source!=='직접 첨부')S(null);else S({...preview,saved:false})}
 return <><Head title="AI 디자인 스튜디오" sub="직원이 검수한 옷을 활용해 하나뿐인 제품을 만들어 드려요."/>
 <form className="orderstudio" onSubmit={e=>{
  const data=values(e)
  run(async()=>{
   if(!preview)return notify('시안을 만들거나 첨부해 주세요.')
   if(!result)return notify('원단과 제작비를 먼저 확인하세요.')
   try{
    const order=await api('design',{...data,spec,choice:choice?{itemId:choice.itemId,fabric:choice.fabric,shade:choice.shade,quality:choice.quality,cmW:choice.cmW,cmH:choice.cmH}:null,title:kind+' 맞춤 제작',image:preview.image,details:'['+preview.source+'] '+brief+'\n'+data.notes})
    await done(order)
   }catch(e){if(e.message.includes('추천 원단'))reload();throw e}
  })
 }}>
 <fieldset disabled={busy}>
 <div className="studio">
 <div><div className="preview">{preview?<img src={preview.image} alt="제작 시안"/>:<div className="placeholder"><PenTool size={44}/><h3>시안 미리보기</h3><p>디자인을 만들거나 이미지를 첨부하세요.</p></div>}</div>
 {preview&&<div className="between"><span className="tag">{preview.source}</span><button type="button" className="soft blue" disabled={busy||!!preview.saved} onClick={()=>member?run(async()=>{
 if(!valid)return notify('완성 치수는 5~200 cm 사이의 정수로 입력하세요.')
 await api('saveDesign',{spec,kind,tone,prompt,image:preview.image,source:preview.source})
 S({...preview,saved:true});await refresh();notify('마이페이지 시안 보관함에 저장했습니다.')
 }):login()}>{preview.saved?'보관 완료':'보관함에 저장'}</button><a href={preview.image} download="reweave-design.jpg"><Download size={16}/> 시안 저장</a></div>}</div>
 <div className="form">
 <h2>어떤 제품을 만들까요?</h2>
 <fieldset disabled={busy}>
 <div className="two"><label>제품<select value={kind} onChange={change(K)}>{['토트백','파우치','앞치마','벽걸이 수납함',...(ai||kind==='기타'?['기타']:[])].map(x=><option key={x}>{x}</option>)}</select></label>
 <label>기본 색상<select value={tone} onChange={change(T)}>{colors.map(c=><option key={c.label}>{c.label}</option>)}</select></label></div>
 <label>원하는 디자인<textarea rows="3" maxLength="480" required value={prompt} onChange={change(P)}/></label>
 <p className="small">제작 가능 소재: 면 · 폴리에스터 · 데님 · 울 · 실크</p>
 <ColorSummary palette={palette} help/>
 {(design.parts.length>0||design.patternLabel)&&<div className="design-intent" aria-live="polite">
 <b>인식한 디자인 조건</b>
 <div>{[...(design.patternLabel?[design.patternLabel]:[]),...design.parts.map(partLabel)].map((label,index)=><span key={index}>{label}</span>)}</div>
 <small>조건이 다르면 설명을 수정해 주세요. 인식되지 않은 설명도 AI에 전달합니다.</small>
 </div>}
 {ai&&design.referenceEligible&&<label className="reference-choice"><input type="checkbox" checked={useReference} onChange={e=>R(e.target.checked)}/> 색상·주머니 위치를 표시한 구조 참고 시안도 전송</label>}
 <div className="row">
 {ai&&<Action busy={busy} type="button" onClick={()=>make(true)}><Sparkles size={18}/>AI 이미지 생성</Action>}
 {kind!=='기타'&&<button type="button" className={ai?'soft':'primary'} onClick={()=>make(false)}><PenTool size={17}/>간편 시안 만들기</button>}
 <UploadField label="시안 첨부" set={img=>set(img,'직접 첨부')}/></div>
 <p className="small">{ai?'AI 이미지 생성 시 제품·색상·소재·치수·설명'+(reference?' 및 기기에서 만든 구조 참고 시안':'')+'을 Cloudflare로 전송합니다. 직접 첨부한 사진은 자동 전송하지 않습니다. 결과는 실제 제작과 다를 수 있습니다.':'현재 간편 시안 모드입니다. 체크, 줄무늬, 단색이나 큰 빨간색 주머니 등을 입력해 보세요. 직접 만든 이미지도 첨부할 수 있어요.'}</p>
 </fieldset>
 <Configure options={options} set={adjust} auto={auto}/>
 </div></div>
 <Recommendations result={result} choice={choice} select={C} reload={reload} error={!valid?'완성 치수는 5~200 cm 사이의 정수로 입력하세요.':reply?.key===key?reply.error:''}/>
 <div className="senddesign form"><h2>제작 의뢰</h2>
 <label>추가 요청<input name="notes" placeholder="예) 예산 4만 원, 안쪽 주머니 추가" maxLength="350"/></label><Contact member={member}/>
 <Action busy={busy} disabled={busy||!result}>시안 제출하고 견적 받기 <ArrowRight size={18}/></Action>
 <p className="small">직원이 실제 소재와 치수를 확인해 견적을 보내면, 주문 조회에서 승인 후 제작을 시작합니다.</p></div></fieldset></form></>
}

