import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,cpSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {createServer} from 'node:net'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'

// Run a separate server using only disposable test data. No public tunnel or paid API request.
const origin='https://reweave-test.trycloudflare.com'
const token='mock-test-token-for-this-run-only'
const pin='staff-test-12345'
const image='data:image/jpeg;base64,/9j/AA=='
const root=fileURLToPath(new URL('../',import.meta.url))
const preload=`
import cp from 'node:child_process'
import {syncBuiltinESMExports} from 'node:module'
import {PassThrough} from 'node:stream'
import {EventEmitter} from 'node:events'
import os from 'node:os'
import assert from 'node:assert/strict'
os.networkInterfaces=()=>({})
cp.spawn=(exe,args,opt)=>{
  assert.match(exe,/cloudflared/i)
  assert.equal(opt.env.STAFF_PASSWORD,undefined)
  assert.equal(opt.env.CLOUDFLARE_API_TOKEN,undefined)
  console.log('testPort='+new URL(args.at(-1)).port)
  const proc=Object.assign(new EventEmitter(),{stdout:new PassThrough(),stderr:new PassThrough()})
  queueMicrotask(()=>proc.stderr.write('| ${origin} |\\n'))
  return proc
}
syncBuiltinESMExports()
globalThis.fetch=async(url,options)=>{
  assert.ok(url.startsWith('https://api.cloudflare.com/client/v4/accounts/'+'a'.repeat(32)+'/ai/run/'))
  assert.equal(options.headers.Authorization,'Bearer ${token}')
  assert.ok(options.body.get('prompt'))
  assert.equal(options.body.has('input_image_2'),process.env.TEST_SCENE==='true')
  return Response.json({result:{image:'/9j/AA=='}})
}
`
await test('공유 접속 · AI 연동, 직원 인증 및 재시작 후 데이터 유지',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'reweave-test-'))
 let child
 async function stop(){
  if(child&&child.exitCode===null&&!child.signalCode){
   const done=once(child,'exit')
   child.kill()
   await done
  }
 }
 t.after(async()=>{await stop();rmSync(dir,{recursive:true,force:true,maxRetries:3})})
 for(const path of ['server','public','src','server.mjs','model.mjs','materials.mjs','pickup-model.mjs','fabric-pricing.mjs'])
  cpSync(join(root,path),join(dir,path),{recursive:true})
 writeFileSync(join(dir,'mock.mjs'),preload)
 writeFileSync(join(dir,'.env'),['CLOUDFLARE_ACCOUNT_ID='+'a'.repeat(32),'CLOUDFLARE_API_TOKEN='+token,'STAFF_PASSWORD='+pin,'SQLITE_FILE=data/keep.sqlite'].join('\n'))
 async function start(mode,scene=false){
  await stop()
  const tmp=createServer()
  tmp.listen(0,'127.0.0.1');await once(tmp,'listening')
  const port=tmp.address().port
  await new Promise(resolve=>tmp.close(resolve))
  const env={PORT:String(port),TEST_SCENE:String(scene)}
  for(const k of ['SystemRoot','SYSTEMROOT','TEMP','TMP','PATH'])if(process.env[k])env[k]=process.env[k]
  child=spawn(process.execPath,['--import','./mock.mjs','server.mjs',...mode?[mode]:[]],{cwd:dir,env,stdio:['ignore','pipe','inherit']})
  let trace=''
  await new Promise((ok,fail)=>{
   const timer=setTimeout(()=>fail(Error('server timeout')),15000)
   child.once('exit',()=>{clearTimeout(timer);fail(Error('server stopped'))})
   child.stdout.on('data',d=>{
    trace+=d
    if(trace.includes(mode==='--share'?'PC QR 화면':mode?'PC 연결 화면':'공통 저장소')){
      clearTimeout(timer);ok()
    }
   })
  })
  assert(!trace.includes(token)&&!trace.includes(pin))
  const tunnel=trace.match(/testPort=(\d+)/)?.[1]
  return async(path,body={},options={})=>{
   const remote=!!tunnel&&!options.local
   const base='http://127.0.0.1:'+(remote?tunnel:port)
   const headers={'Content-Type':'application/json',Origin:remote?origin:base,Cookie:options.cookie||''}
   const res=await fetch(base+path,{headers,...(body===null?{}:{method:'POST',body:JSON.stringify(body)})})
   const content=await res.text()
   assert(!content.includes(token)&&!content.includes(pin))
   assert.equal(res.status,options.status||200,path+' '+content.slice(0,95))
   return {body:body===null?content:JSON.parse(content),cookie:res.headers.get('set-cookie')?.split(';')[0]}
  }
 }
 let call=await start('--share')
 const home=(await call('/api/home')).body
 assert(home.ai)
 assert((await call('/mobile',null,{local:true})).body.includes(origin))
 for(const url of ['/.env','/data/keep.sqlite','/mobile'])await call(url,null,{status:404})
 for(const key of ['manage','pickupSchedule','pickupComplete'])await call('/api/'+key,{},{status:401})
 await call('/api/login',{pin:'2468'},{status:401})
 const staff=(await call('/api/login',{pin})).cookie
 assert((await call('/api/home',{},{cookie:staff})).body.staff)
 assert(!(await call('/api/home',{},{cookie:staff,local:true})).body.staff)
 assert.equal((await call('/api/generate',{prompt:'데님 가방'})).body.image,image)
 const phone='01000000000',customer='테스트',email='test@example.invalid',password='customer-test'
 const day=new Date(Date.now()+86400000).toISOString().slice(0,10)
 const item=home.items.find(x=>x.route==='resale')
 const order=(await call('/api/order',{itemId:item.id,qty:1,phone,customer})).body
 const pickup=(await call('/api/pickupCreate',{phone,customer,address:'가상 도로 123',preferredDay:day,preferredSlot:'오전 (09:00~12:00)',estimatedQty:4,consent:true})).body
 await call('/api/signup',{name:customer,phone,kind:'personal',email,password})
 const pc=(await call('/api/login',{pin},{local:true})).cookie
 const data=(await call('/api/manage',{},{local:true,cookie:pc})).body
 assert(data.orders.some(x=>x.id===order.id)&&data.pickups.some(x=>x.id===pickup.id))
 await call('/api/pickupSchedule',{...pickup,confirmedDay:day,confirmedSlot:'오후 (13:00~17:00)'},{cookie:staff})
 assert(existsSync(join(dir,'data','keep.sqlite')))
 for(const mode of ['--direct','--mobile','', '--share']){
   call=await start(mode,true)
   const state=(await call('/api/home',{},{cookie:staff})).body
   assert(state.ai&&!state.staff)
   assert.equal((await call('/api/pickupLookup',{id:pickup.id,phone})).body.stage,'방문 확정')
   assert.equal((await call('/api/lookup',{id:order.id,phone})).body.id,order.id)
   assert(!state.items.some(x=>x.id===item.id))
 }
 const member=(await call('/api/signin',{email,password})).cookie
 assert((await call('/api/home',{},{cookie:member})).body.member)
 const {id,price}=home.items.find(x=>x.route==='event')
 const scene={occasion:'대학 축제',place:'실내',mood:'내추럴',tone:'블루',budget:price,products:[{id,price}],frames:[image,image,image],consent:true}
 assert.equal((await call('/api/styleVenue',scene)).body.image,image)
})
