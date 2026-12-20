import {createInterface} from 'node:readline/promises'
import {Writable} from 'node:stream'
import {existsSync,readFileSync,writeFileSync,renameSync,rmSync} from 'node:fs'
import {parseEnv} from 'node:util'
import {fileURLToPath} from 'node:url'
import {randomUUID} from 'node:crypto'

process.chdir(fileURLToPath(new URL('.',import.meta.url)))
let hidden=false
const output=new Writable({
  write(chunk,encoding,next){ if(!hidden) process.stdout.write(chunk); next() }
})
const rl=createInterface({input:process.stdin,output,terminal:true,historySize:0})
rl.on('SIGINT',()=>{rl.close();process.exit(1)})
const file='.env.'+randomUUID()+'.tmp'
try {
  let settings=existsSync('.env') ? readFileSync('.env','utf8') : ''
  const local=parseEnv(settings)
  const id=local.CLOUDFLARE_ACCOUNT_ID || (await rl.question('Cloudflare Account ID: ')).trim()
  if(!/^[0-9a-f]{32}$/i.test(id)) throw new Error('id')
  console.log('Cloudflare 계정 확인 완료 (끝 4자리 '+id.slice(-4)+')')
  console.log('새 API 토큰을 붙여넣고 Enter를 누르세요. 화면에는 표시되지 않습니다.')
  hidden=true
  const token=(await rl.question('')).trim()
  hidden=false
  console.log()
  if(!/^[a-zA-Z0-9_.-]{20,512}$/.test(token) || token===id) throw new Error('token')
  for (const [key,value] of Object.entries({CLOUDFLARE_ACCOUNT_ID:id,CLOUDFLARE_API_TOKEN:token})){
    const pattern=new RegExp('^[ \\t]*(?:export[ \\t]+)?'+key+'[ \\t]*=.*$','gm')
    settings=pattern.test(settings)?settings.replace(pattern,key+'='+value):settings.trimEnd()+'\n'+key+'='+value+'\n'
  }
  if(parseEnv(settings).CLOUDFLARE_API_TOKEN!==token) throw new Error('config')
  writeFileSync(file,settings,{mode:0o600,flag:'wx'})
  renameSync(file,'.env')
  console.log('이 PC의 .env에 저장했습니다. 리위브에서 AI 디자인을 열고 새로고침하세요.')
} catch (e) {
  console.error(e.message==='id'?'계정 ID 32자리를 확인하세요.':e.message==='token'?'토큰 형식을 확인하세요.':'설정을 저장할 수 없습니다. .env 파일 권한을 확인하세요.')
  process.exitCode=1
} finally {
  rl.close()
  rmSync(file,{force:true})
}
