import test from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {findNetworks,validHost,pairing,sameNetwork} from '../server/mobile.mjs'

const lan={address:'192.168.20.3',netmask:'255.255.255.0',name:'Wi-Fi'}
await test('사설 IPv4 및 동일 네트워크 제한',()=>{
 const networks=findNetworks({'Wi-Fi':[lan,{...lan,internal:true,address:'192.168.20.6'}],other:[{...lan,address:'192.0.2.4'},{...lan,address:'fe80::a'}]})
 assert.deepEqual(networks,[lan])
 assert(sameNetwork(lan,'192.168.20.94'))
 assert(!sameNetwork(lan,'192.168.21.94'))
 assert(!sameNetwork(lan,'127.0.0.1'))
 assert(!sameNetwork(lan,'203.0.113.8'))
})
await test('PC와 모바일의 Host와 Origin 검사',()=>{
 const req={headers:{host:'192.168.20.3:3210',origin:'http://192.168.20.3:3210'},socket:{remoteAddress:'192.168.20.94'},method:'POST'}
 assert(validHost(req,lan,3210))
 assert(!validHost(req,null,3210))
 assert(!validHost(req,lan,3000))
 req.headers.origin='http://other.example'
 assert(!validHost(req,lan,3210))
 req.headers={host:'localhost:3210'}
 assert(!validHost(req,lan,3210))
 assert(validHost(req,null,3210))
})
await test('QR 화면과 휴대폰 연결 번호, 접근 거부, 쿠키 및 서버 재시작',async()=>{
 let gate=pairing(3210)
 const server=createServer(async (req,res)=>{
  if(req.url==='/panel-test')return gate.panel(res,[lan])
  if(await gate.allow(req,res,req.url))res.end('OK')
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{
  const base='http://127.0.0.1:'+server.address().port
  const pairingForm=await (await fetch(base+'/')).text()
  assert(!pairingForm.includes(gate.code))
  const page=await (await fetch(base+'/panel-test')).text()
  assert(page.includes('data:image/gif;base64,')&&page.includes('http://192.168.20.3:3210')&&page.includes(gate.code))
  const read=cookie=>fetch(base+'/api/home',{headers:{cookie}})
  assert.equal((await read('')).status,403)
  const pair=code=>fetch(base+'/pair',{method:'POST',body:new URLSearchParams({code}),redirect:'manual'})
  assert.equal((await pair('000000')).status,403)
  const pass=await pair(gate.code)
  assert.equal(pass.status,303)
  const cookie=pass.headers.get('set-cookie').split(';')[0]
  assert.equal((await read(cookie)).status,200)
  gate=pairing(3210)
  assert.equal((await read(cookie)).status,403)
  for(let i=0;i<6;i++)assert.equal((await pair('000000')).status,403)
  assert.equal((await pair('000000')).status,429)
 }finally{server.close()}
})
