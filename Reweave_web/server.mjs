import {startTunnel,sharedRequest} from './server/share.mjs'
import {createServer} from 'node:http'
import {readFileSync,existsSync} from 'node:fs'
import {randomBytes} from 'node:crypto'
import {findNetworks,validHost,pairing} from './server/mobile.mjs'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.', import.meta.url)))
// ai.mjs re-reads the local Cloudflare settings after each token change.
const aiLocal=['CLOUDFLARE_ACCOUNT_ID','CLOUDFLARE_API_TOKEN'].filter(k=>process.env[k]===undefined)
if(existsSync('.env'))process.loadEnvFile('.env')
for(const k of aiLocal)delete process.env[k]
const sharing=process.argv.includes('--share')
const direct=process.argv.includes('--direct')
const mobile=direct||process.argv.includes('--mobile')
if(sharing&&mobile)throw Error('--share와 다른 접속 모드는 각각 실행하세요.')
// A transport changes only the listener. All connections share the configured DB and AI client.
const {configured}=await import('./server/ai.mjs')
const {init,demo,isMysql}=await import('./server/database.mjs')
const {api,fail}=await import('./server/api.mjs')
const {authenticate}=await import('./server/accounts.mjs')
await init()
const port=Number(process.env.PORT||3210)
if(!Number.isInteger(port)||port<1||port>65535)throw Error('PORT는 1~65535의 정수로 지정하세요.')
const pair=(mobile||sharing)?pairing(port,direct||sharing):null
let shareOrigin='',tunnelPort=0
const active=[]
const cookie='rw_'+port
const configuredPassword=process.env.STAFF_PASSWORD||''
const networked=sharing||mobile
const useConfigured=!!configuredPassword&&(!networked||configuredPassword.length>=12)
const pin=useConfigured?configuredPassword:(!networked&&demo?'2468':randomBytes(12).toString('hex'))
if(networked&&configuredPassword&&!useConfigured)console.warn('공유 모드의 STAFF_PASSWORD는 12자 이상이어야 합니다. 이번 실행에는 임시 직원 암호를 사용합니다.')
if(!useConfigured)console.log('직원 암호 (현재 실행): '+pin)
const sessions=new Map()
const files={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/app.css':['app.css','text/css; charset=utf-8'],'/collection.png':['collection.png','image/png'],'/logo.svg':['logo.svg','image/svg+xml']}

setInterval(()=>{for(const [key,s] of sessions)if(s.expires<=Date.now())sessions.delete(key)},600000).unref()
function makeServer(net,external=false){
 const remote=external||!!net
 const scope=external?'tunnel':net?'lan':'pc'
 const attempts={login:[],signin:[],signup:[]}
 let windowStart=0, attemptsInWindow=0
 return createServer(async(req,res)=>{
 if(remote){
  res.setHeader('Referrer-Policy','same-origin')
  res.setHeader('X-Robots-Tag','noindex, nofollow, noarchive')
 }
 res.setHeader('Cache-Control','no-store')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
 try{
  if(external?!sharedRequest(req,shareOrigin,tunnelPort):!validHost(req,net,port))fail('허용되지 않은 접속 주소입니다.',403)
  const url=new URL(req.url,'http://localhost')
  if(!external&&!net&&pair&&req.method==='GET'&&url.pathname==='/mobile')return pair.panel(res,active,shareOrigin)
  if(net&&!direct&&!await pair.allow(req,res,url.pathname))return
  if(req.method==='GET'&&Object.hasOwn(files,url.pathname)){
   const [file,type]=files[url.pathname]
   res.setHeader('Content-Type',type)
   if(file==='collection.png')res.setHeader('Cache-Control','public, max-age=3600')
   return res.end(readFileSync('public/'+file))
  }
  if(!url.pathname.startsWith('/api/'))fail('페이지를 찾을 수 없습니다.',404)
  const path=url.pathname.slice(5),token=req.headers.cookie?.split(/; */).find(t=>t.startsWith(cookie+'='))?.slice(cookie.length+1)
  if(remote&&req.method==='POST'&&path!=='home'){
   const now=Date.now()
   if(now-windowStart>=60000){windowStart=now;attemptsInWindow=0}
   if(++attemptsInWindow>180)fail('요청이 많습니다. 잠시 후 다시 시도하세요.',429)
  }
  const session=sessions.get(token)
  const {staff=false,memberId=null}=session?.expires>Date.now() && session.scope===scope?session:{}
  const expected=req.headers['x-reweave-user']
  if(expected&&path!=='home'&&expected!==(staff?'staff':memberId||'guest'))fail('로그인 상태가 변경되었습니다. 새로고침 후 다시 시도하세요.',401)
  if(path==='image'&&req.method==='GET'){
   const {content}=await api(path,{id:url.searchParams.get('id')},staff,memberId)
   res.setHeader('Content-Type',content.split(';')[0].slice(5))
   return res.end(Buffer.from(content.split(',')[1],'base64'))
  }
  if(req.method!=='POST'||req.headers['content-type']!=='application/json')fail('JSON 요청이 필요합니다.',405)
  let len=0,buf=[]
  for await(const chunk of req){len+=chunk.length;if(len>4500000)fail('이미지는 3MB 이하로 첨부하세요.',413);buf.push(chunk)}
  const b=JSON.parse(Buffer.concat(buf).toString())
  let result={}
  if(Object.hasOwn(attempts,path)){
   const now=Date.now(),recent=attempts[path]=attempts[path].filter(t=>t>now-60000)
   if(recent.length>=8)fail('1분 후 다시 시도하세요.',429)
   recent.push(now)
   const employee=path==='login'
   if(employee&&b.pin!==pin)fail('직원 암호가 일치하지 않습니다.',401)
   const user=employee?null:await authenticate(path,b)
   if(path!=='signup'){const index=recent.indexOf(now);if(index!==-1)recent.splice(index,1)}
   const key=randomBytes(24).toString('hex')
   sessions.delete(token)
   sessions.set(key,{scope,staff:employee,memberId:user,expires:Date.now()+28800000})
   res.setHeader('Set-Cookie',cookie+'='+key+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800'+(external?'; Secure':''))
  }else if(path==='logout'){
   sessions.delete(token)
   res.setHeader('Set-Cookie',cookie+'=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0'+(external?'; Secure':''))
  }else result=await api(path,b,staff,memberId)
  res.setHeader('Content-Type','application/json; charset=utf-8')
  res.end(JSON.stringify(result))
 }catch(e){
  if(!e.status)console.error(e.code||e.name)
  res.writeHead(e.status||400,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify({error:e.status?e.message:/UNIQUE|DUP/.test(e.code+e.message)?'등록된 이름입니다. 다른 이름을 입력하세요.':'요청을 처리하지 못했습니다. 입력값을 확인하세요.'}))
 }
})
}
const server=makeServer(null)
server.on('error',err=>{
 if(err.code!=='EADDRINUSE') throw err
 console.error('이미 사용 중인 포트입니다. 기존 서버를 종료하거나 .env에서 PORT 값을 변경하세요.')
 process.exit(1)
})
server.listen(port,'127.0.0.1',async()=>{
 const address='http://127.0.0.1:'+server.address().port
 console.log('Reweave · '+(isMysql?'MySQL':'SQLite')+' · '+address)
 console.log('공통 저장소: '+(isMysql?'MySQL':process.env.SQLITE_FILE||'data/reweave.sqlite'))
 console.log(configured()?'Workers AI 설정 확인 (실제 인증은 생성 시 확인)':'Workers AI 설정 없음 · 원본 .env 또는 setup-cloudflare.cmd를 확인하세요.')
 if(networked)console.log('PC와 휴대폰이 같은 DB를 사용합니다. 접속자가 AI를 생성하면 계정 사용량이 차감될 수 있습니다. 신뢰하는 사람에게만 주소를 공유하세요.')
 if(mobile){
  let networks=[]
  try{networks=findNetworks()}catch{console.warn('PC 네트워크 정보를 불러오지 못했습니다.')}
  const selected=process.env.MOBILE_IP
  if(selected)networks=networks.filter(n=>n.address===selected)
  for(const net of networks){
   await new Promise(resolve=>{
    const listener=makeServer(net)
    listener.on('error',err=>{console.warn(net.address+' 연결 실패: '+err.code);resolve()})
    listener.listen(port,net.address,()=>{active.push(net);resolve()})
   })
  }
  console.log('PC 연결 화면: '+address+'/mobile')
  if(active.length){
   for(const net of active)console.log('휴대폰 ('+net.name+'): http://'+net.address+':'+port)
   if(direct)console.log('주소만으로 접속됩니다. 같은 네트워크의 누구나 마켓을 열 수 있습니다.')
   else console.log('휴대폰 접속 번호: '+pair.code)
   console.log('시연용 HTTP입니다. 신뢰할 수 있는 사설망과 테스트 데이터만 사용하세요.')
  }else console.warn('사설망 연결이 없습니다. Wi-Fi와 MOBILE_IP 설정을 확인하고 다시 시작하세요.')
 }
 if(sharing){
  console.log('인터넷 임시 접속 주소를 발급 중입니다. 링크를 아는 누구나 접속할 수 있습니다.')
  const tunnel=makeServer(null,true)
  tunnel.listen(0,'127.0.0.1',()=>{
   tunnelPort=tunnel.address().port
   startTunnel(tunnelPort,origin=>{
    shareOrigin=origin
    console.log('\n휴대폰 접속 주소 (LTE·5G·Wi-Fi): '+origin)
    console.log('PC QR 화면: '+address+'/mobile')
    console.log('Ctrl+C로 종료하면 임시 링크가 닫힙니다. 저장한 데이터는 DB에 남습니다.')
    openPage(address+'/mobile')
   })
  })
 }else openPage(mobile?address+'/mobile':address)
})
function openPage(address){
 if(process.platform==='win32'&&process.argv.includes('--open')){
  const browser=spawn('rundll32.exe',['url.dll,FileProtocolHandler',address],{stdio:'ignore',windowsHide:true})
  browser.on('error',()=>console.log('브라우저에서 위 주소를 열어 주세요.'))
  browser.unref()
 }
}
