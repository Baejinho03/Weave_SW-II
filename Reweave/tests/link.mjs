import test from 'node:test'
import assert from 'node:assert/strict'
import {pairing} from '../server/mobile.mjs'
import {quickURL,sharedRequest} from '../server/share.mjs'

await test('직접 접속용 QR에 인증번호가 표시되지 않음',()=>{
 let html
 const res={writeHead(){},end(value){html=value}}
 const gate=pairing(3210,true)
 gate.panel(res,[{name:'Wi-Fi',address:'192.168.1.24'}])
 assert(html.includes('http://192.168.1.24:3210')&&!html.includes('<strong>'))
 gate.panel(res,[],'https://sample-app.trycloudflare.com')
 assert(html.includes('https://sample-app.trycloudflare.com')&&!html.includes('<strong>'))
})
await test('임시 HTTPS 주소만 추출',()=>{
 assert.equal(quickURL('|  https://example-cloud-one.trycloudflare.com    |'),'https://example-cloud-one.trycloudflare.com')
 assert.equal(quickURL('https://example-cloud-one.trycloudflare.com.invalid/'),undefined)
 assert.equal(quickURL('https://developers.cloudflare.com/'),undefined)
 assert.equal(quickURL('https://api.trycloudflare.com/tunnel'),undefined)
})
await test('임시 시연 외부 요청과 PC 전용 연결 구분',()=>{
 const origin='https://example-cloud-one.trycloudflare.com'
 const req={socket:{remoteAddress:'127.0.0.1'},headers:{host:new URL(origin).host,origin},method:'POST'}
 assert(sharedRequest(req,origin,10899))
 assert(!sharedRequest(req,'',10899))
 req.headers.origin='https://untrusted.invalid'
 assert(!sharedRequest(req,origin,10899))
 req.headers={host:'127.0.0.1:10899'}
 assert(!sharedRequest(req,origin,10899))
 req.method='GET'
 assert(sharedRequest(req,origin,10899))
 req.headers.host='localhost:3210'
 assert(!sharedRequest(req,origin,10899))
})
