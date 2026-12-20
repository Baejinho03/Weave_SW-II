import { readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import { colors } from '../src/colors.mjs'
import { englishDesign,productNames } from '../src/design-spec.mjs'

export const MODEL = '@cf/black-forest-labs/flux-2-klein-4b'
const validId = /^[0-9a-f]{32}$/i
const validToken = /^[a-zA-Z0-9_.-]{20,512}$/

// Only resolve these two settings. Never return the values to a browser.
function credentials() {
  let local = {}
  try {
    local = parseEnv(readFileSync('.env', 'utf8'))
  } catch (e) {
    if (e.code !== 'ENOENT') return null
  }
  const id = process.env.CLOUDFLARE_ACCOUNT_ID ?? local.CLOUDFLARE_ACCOUNT_ID
  const token = process.env.CLOUDFLARE_API_TOKEN ?? local.CLOUDFLARE_API_TOKEN
  return validId.test(id || '') && validToken.test(token || '') ? { id, token } : null
}
export const configured = () => Boolean(credentials())

export function designPrompt(brief) {
  if(typeof brief==='object')return englishDesign(brief,Boolean(brief.reference))
  // Older clients sent product · color instruction · description. Discard the outdated fixed trim ratio.
  const [kind,tone,...rest]=brief.split(' · ')
  const color=colors.find(c=>c.label===tone)||colors.find(c=>tone?.startsWith('Main fabric body in '+c.en+'.')||tone?.startsWith('Main body and all trim in '+c.en+'.')||tone?.startsWith('Dominant '+c.en+' fabric body'))
  const desc=color&&rest.length?rest.join(' · '):brief
  const mat=/ · Main textile material: (면|폴리에스터|데님|울|실크)$/.exec(desc)
  const material=mat?.[1]||({'데님':'데님','면':'면','폴리에스터':'폴리에스터','울':'울','실크':'실크'}[desc])||'무관'
  return englishDesign({kind:productNames[kind]?kind:'기타',tone:color?.label||'블루',material,description:mat?desc.slice(0,mat.index):desc})
}

// Browser-generated sketch: limit both encoded bytes and decoded JPEG dimensions.
export function referenceBytes(uri,fail){
  if(typeof uri!=='string'||uri.length>400000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(uri))fail('참고 시안의 이미지 형식을 확인하세요.')
  const raw=Buffer.from(uri.split(',')[1],'base64')
  if(raw.subarray(0,2).toString('hex')!=='ffd8')fail('올바른 참고 시안이 아닙니다.')
  let pos=2
  while(pos+4<raw.length){
    if(raw[pos++]!==255)break
    while(raw[pos]===255)pos++
    const marker=raw[pos++]
    if(marker===0xda||marker===0xd9)break
    if(pos+2>raw.length)break
    const len=raw.readUInt16BE(pos)
    if(len<2||pos+len>raw.length)break
    if([0xc0,0xc1,0xc2].includes(marker)&&len>=8){
      const h=raw.readUInt16BE(pos+3),w=raw.readUInt16BE(pos+5)
      if(w>0&&h>0&&w<512&&h<512)return raw
      break
    }
    pos+=len
  }
  fail('참고 시안은 가로·세로 512픽셀 미만의 JPEG여야 합니다.')
}

export async function requestImage(auth, brief, fail, call = fetch) {
  const form=new FormData()
  form.append('prompt',designPrompt(brief))
  form.append('width','1024');form.append('height','1024')
  form.append('guidance','4')
  if(typeof brief==='object'&&brief.reference)form.append('input_image_0',new Blob([referenceBytes(brief.reference,fail)],{type:'image/jpeg'}),'layout.jpg')
  const response = await call('https://api.cloudflare.com/client/v4/accounts/' + auth.id + '/ai/run/' + MODEL, {
    method:'POST', redirect:'error', signal:AbortSignal.timeout(90000),
    headers:{Authorization:'Bearer ' + auth.token},body:form
  })
  return decodeImage(response,fail)
}
export async function requestVenue(auth,prompt,frames,fail,call=fetch,ratio=1){
 if(!Array.isArray(frames)||frames.length!==3)fail('공간 사진과 배치도, 제품 사진을 준비하세요.')
 const form=new FormData()
 form.append('prompt',prompt)
 const aspect=Math.min(4,Math.max(.25,Number(ratio)||1))
 form.append('width',String(Math.round(32*Math.min(1,aspect))*32))
 form.append('height',String(Math.round(32*Math.min(1,1/aspect))*32))
 for(const [index,uri] of frames.entries()){
  if(typeof uri!=='string'||uri.length>750000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(uri))fail('공간 사진의 형식을 확인하세요.')
  const bytes=Buffer.from(uri.split(',')[1],'base64')
  if(bytes.subarray(0,3).toString('hex')!=='ffd8ff')fail('올바른 사진이 아닙니다.')
  form.append('input_image_'+index,new Blob([bytes],{type:'image/jpeg'}),'scene'+index+'.jpg')
 }
 const response=await call('https://api.cloudflare.com/client/v4/accounts/'+auth.id+'/ai/run/@cf/black-forest-labs/flux-2-klein-4b',{
  method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
  headers:{Authorization:'Bearer '+auth.token},body:form
 })
 return decodeImage(response,fail)
}
async function decodeImage(response,fail){
  if ([401,403].includes(response.status)) fail('Cloudflare 계정 ID와 Workers AI 토큰 권한을 확인하세요.',502)
  if ([402,429].includes(response.status)) fail('Cloudflare 사용 한도나 요청 빈도를 확인하세요. 간편 시안은 계속 사용할 수 있어요.',429)
  if (!response.ok) fail('이미지 생성 요청을 처리하지 못했습니다. Cloudflare 응답 코드 ' + response.status,502)
  const type = response.headers.get('content-type') || ''
  let raw
  if (type.startsWith('image/')) {
    raw = Buffer.from(await response.arrayBuffer())
  } else {
    const payload = await response.json()
    const image = payload.result?.image ?? payload.image
    if (payload.success === false || typeof image !== 'string') fail('Cloudflare가 이미지를 반환하지 않았습니다. 입력 내용을 확인하세요.',502)
    raw = Buffer.from(image.replace(/^data:image\/(jpeg|png|webp);base64,/,''),'base64')
  }
  if (raw.length > 3100000) fail('생성된 이미지가 3MB를 넘었습니다. 다시 생성해 주세요.',413)
  const mime = raw.subarray(0,3).toString('hex') === 'ffd8ff' ? 'jpeg'
    : raw.subarray(0,8).toString('hex') === '89504e470d0a1a0a' ? 'png'
    : raw.toString('ascii',0,4) === 'RIFF' && raw.toString('ascii',8,12) === 'WEBP' ? 'webp' : ''
  if (!mime) fail('올바른 시안 이미지를 받지 못했습니다.',502)
  return {image:'data:image/'+mime+';base64,'+raw.toString('base64')}
}

let busy=false, last=0
export async function generate(prompt,fail,frames,ratio) {
  const auth = credentials()
  if (!auth) fail('Cloudflare 연결 정보가 없습니다. 간편 시안이나 첨부를 이용하세요.',503)
  if (busy || Date.now()-last < 10000) fail('이전 이미지 요청 후 10초 이상 기다려 주세요.',429)
  busy=true
  last=Date.now()
  try {
    return frames!==undefined?await requestVenue(auth,prompt,frames,fail,fetch,ratio):await requestImage(auth,prompt,fail)
  } catch (e) {
    if (e.status) throw e
    fail('이미지 서버와 통신하지 못했습니다. 간편 시안 또는 첨부를 이용하세요.',502)
  } finally {
    busy=false
  }
}
