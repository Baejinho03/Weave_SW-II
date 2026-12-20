import {spawn} from 'node:child_process'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {createInterface} from 'node:readline'

export function quickURL(text){
  // Only accept the generated HTTPS name, never the documentation or API host.
  return text.match(/https:\/\/(?!api\.)[a-z0-9]+(?:-[a-z0-9]+)*\.trycloudflare\.com(?=$|[\s/|])/i)?.[0]?.toLowerCase()
}
export function sharedRequest(req,origin,tunnelPort){
  if(!origin || req.socket.remoteAddress!=='127.0.0.1')return false
  const host=req.headers.host
  if(host!==new URL(origin).host && host!=='127.0.0.1:'+tunnelPort)return false
  if(req.headers.origin && req.headers.origin!==origin)return false
  if(req.method==='POST')return req.headers.origin===origin
  return req.method==='GET'||req.method==='HEAD'
}

export function startTunnel(port,onReady){
  const candidates=process.platform==='win32'?['cloudflared-windows-amd64.exe','cloudflared.exe']:[]
  const local=candidates.map(f=>resolve(f)).find(f=>existsSync(f))
  const exe=local||(process.platform==='win32'?'cloudflared.exe':'cloudflared')
  let origin,stopping=false
  // The tunnel forwards HTTP only. Never pass the app's credentials to the connector.
  const env={...process.env}
  for(const key of Object.keys(env)){
    if(/^(?:CLOUDFLARE_|STAFF_PASSWORD$|DB_|SQLITE_FILE$)/i.test(key))delete env[key]
  }
  const child=spawn(exe,['tunnel','--url','http://127.0.0.1:'+port],{
    stdio:['ignore','pipe','pipe'],windowsHide:true,env
  })
  function stop(code){
    if(stopping)return
    stopping=true
    if(child.pid && child.exitCode===null)child.kill()
    process.exit(code)
  }
  process.once('SIGINT',()=>stop(0))
  process.once('SIGTERM',()=>stop(0))
  process.once('exit',()=>{if(child.pid && !child.killed && child.exitCode===null)child.kill()})
  child.once('error',err=>{
    console.error(err.code==='ENOENT' ?
      'cloudflared를 찾지 못했습니다. 기존 cloudflared.exe 또는 cloudflared-windows-amd64.exe를 이 폴더로 복사한 후 다시 실행하세요. 없으면 LINK.md의 다운로드 안내를 확인하세요.' :
      'cloudflared 실행 실패: '+err.message)
    stop(1)
  })
  child.once('exit',code=>{
    if(!stopping)console.error('외부 연결이 종료되었습니다. 네트워크와 cloudflared 설정을 확인하세요.')
    stop(code||1)
  })
  const timeout=setTimeout(()=>{console.error('임시 주소 발급 시간 초과. 인터넷 연결을 확인하세요.');stop(1)},90000)
  for(const stream of [child.stdout,child.stderr]){
    createInterface({input:stream}).on('line',line=>{
      if(!origin){
        origin=quickURL(line)
        if(origin){clearTimeout(timeout);onReady(origin)}
      }
      if(/\bERR\b|failed to request quick tunnel/i.test(line))console.error(line)
    })
  }
}
