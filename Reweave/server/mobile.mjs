import { networkInterfaces } from 'node:os'
import { isIPv4 } from 'node:net'
import { randomBytes, randomInt } from 'node:crypto'
import qr from './qr-bundle.mjs'

export function privateIP(ip) {
  return isIPv4(ip) && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip)
}
export function findNetworks(interfaces = networkInterfaces()) {
  const list = new Map()
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const net of addresses || []) {
      if (!net.internal && privateIP(net.address) && isIPv4(net.netmask)) {
        list.set(net.address, {address:net.address, netmask:net.netmask, name})
      }
    }
  }
  return [...list.values()].sort((a,b) => rank(a.name)-rank(b.name))
}
function rank(name){
  if (/virtual|vmware|vbox|hyper-v|wsl|vethernet|docker|vpn/i.test(name)) return 2
  return /wi-?fi|wlan|무선|ethernet|이더넷/i.test(name)?0:1
}
export function sameNetwork(net, remote){
  if (!privateIP(remote)) return false
  const client=remote.split('.'), mask=net.netmask.split('.')
  return net.address.split('.').every((value,i)=>(value & mask[i])===(client[i] & mask[i]))
}
export function validHost(req,net,port){
  const host=req.headers.host
  if(net ? host!==net.address+':'+port || !sameNetwork(net,req.socket.remoteAddress)
         : host!=='127.0.0.1:'+port && host!=='localhost:'+port) return false
  if(req.headers.origin && req.headers.origin!=='http://'+host)return false
  if(req.headers['sec-fetch-site']==='cross-site' && req.method!=='GET')return false
  return true
}
const escapeHtml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function page(res,content,status=200){
  res.writeHead(status,{'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'same-origin'})
  res.end(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Reweave · 휴대폰 연결</title>
  <style>*{box-sizing:border-box}body{margin:0;background:#f3f6fc;font-family:"Pretendard","Noto Sans KR","Malgun Gothic",sans-serif;line-height:1.6;color:#142849;word-break:keep-all;overflow-wrap:anywhere}
  main{max-width:640px;margin:5vh auto;padding:20px}section{background:#fff;padding:clamp(18px,5vw,35px);border-radius:20px;box-shadow:0 9px 35px #1435680c}
  h1{font-size:26px;margin:10px 0;letter-spacing:-1px}p{margin:12px 0;color:#53637d}b{font-size:22px;color:#1756df}
  strong{display:block;font-size:32px;letter-spacing:5px}article{display:flex;align-items:center;flex-wrap:wrap;gap:12px;padding:15px 0;border-top:1px solid #e6ebf5}
  img{image-rendering:pixelated;max-width:100%}small{color:#60708d}button,a,input{display:block;text-decoration:none;width:100%;margin-top:12px;border:none;background:#1855dd;color:#fff;padding:13px;border-radius:10px;font:inherit;font-weight:700;cursor:pointer;text-align:center}
  input{font-size:24px;letter-spacing:4px;border:1px solid #afc4e9;color:#142849;background:#f8faff}.error{color:#b6242e}</style></head><body>
  <main><section><b>Reweave</b>${content}</section></main></body></html>`)
}

// Only the loopback listener can show the pairing code. Never include the code in a URL.
export function pairing(port,direct=false){
  const code=String(randomInt(100000,1000000))
  const cookieName='rw_device_'+port
  const token=randomBytes(32).toString('hex')
  const failures=new Map()
  function panel(res,networks,shareOrigin=''){
    if(shareOrigin)networks=[{name:'외부 접속 · LTE, 5G, Wi-Fi'}]
    const cards=networks.map(net=>{
      const address=shareOrigin||'http://'+net.address+':'+port
      const qrCode=qr(0,'M'); qrCode.addData(address);qrCode.make()
      return `<article><img alt="접속 주소 QR 코드" src="${qrCode.createDataURL(5)}"><div><small>${escapeHtml(net.name)}</small><div>${address}</div></div></article>`
    }).join('')
    const help=shareOrigin?'휴대폰에 아래 HTTPS 주소를 보내거나 QR 코드를 스캔하세요. 인터넷에서 링크를 아는 누구나 접속할 수 있습니다.':
      direct?'같은 공유기에 연결한 휴대폰에 아래 주소를 입력하세요. QR 코드로도 바로 열립니다.':'같은 공유기에 연결한 휴대폰에서 아래 주소를 열고 접속 번호를 입력하세요.'
    const security=shareOrigin?'서버를 종료해도 신청 내역은 PC와 공유하는 DB에 남습니다. AI 사용량이 차감될 수 있으니 신뢰하는 사람에게만 주소를 보내세요.':
      direct?'같은 네트워크에서 주소를 아는 누구나 접속할 수 있습니다. PC와 같은 DB에 기록됩니다. 신뢰하는 네트워크에서만 사용하세요.':'신뢰할 수 있는 사설망에서 예시 데이터로만 시연하세요. 서버를 재시작하면 접속 번호가 바뀝니다.'
    const pin=direct?'':'<small>휴대폰 접속 번호</small><strong>'+code+'</strong>'
    page(res,`<h1>휴대폰에서 열기</h1>${cards?'<p>'+help+'</p>'+pin+cards:
    '<p class="error">사용할 수 있는 주소가 없습니다. 터미널의 네트워크 연결 안내를 확인하세요.</p>'}
    <small>${security}</small><a href="/">PC 마켓 열기</a>`)
  }
  async function allow(req,res,path){
    if(req.headers.cookie?.split(/;\s*/).includes(cookieName+'='+token))return true
    const prompt=(error='',status=200)=>page(res,`<h1>휴대폰 연결</h1><p>PC의 연결 화면에 표시된 6자리 접속 번호를 입력하세요.</p>
      <form method="post" action="/pair"><label>접속 번호<input name="code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="off"></label>
      ${error?'<p role="alert" class="error">'+error+'</p>':''}<button>마켓 열기</button></form>`,status)
    if(req.method==='GET'&&path==='/'){prompt();return false}
    if(req.method==='POST'&&path==='/pair'){
      const remote=req.socket.remoteAddress
      const now=Date.now()
      for(const [k,v] of failures)if(v.until<=now)failures.delete(k)
      const entry=failures.get(remote)||{until:now+60000,count:0}
      if(entry.count>=6){prompt('1분 후 다시 시도하세요.',429);return false}
      let data=''
      for await(const chunk of req){data+=chunk;if(data.length>128){prompt('입력값을 확인하세요.',400);return false}}
      if(new URLSearchParams(data).get('code')!==code){
        entry.count++;failures.set(remote,entry);prompt('접속 번호가 일치하지 않습니다.',403);return false
      }
      failures.delete(remote)
      res.writeHead(303,{'Set-Cookie':cookieName+'='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800',Location:'/'})
      res.end(); return false
    }
    res.writeHead(403,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify({error:'연결이 만료되었습니다. 새로고침 후 PC의 접속 번호를 입력하세요.'}));return false
  }
  return {panel, allow, code}
}
