import {installCatalog} from './catalog.mjs'
import {migrate24} from './migrate-24.mjs'
import {mkdirSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
export const id=()=>randomUUID().replaceAll('-','').slice(0,16)
export const today=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10)
export const demo=process.env.SEED_DEMO!=='false'
export const isMysql=process.env.DB_DRIVER==='mysql'
let db
if(isMysql){
 const mysql=(await import('mysql2/promise')).default
 db=await mysql.createPool({host:process.env.DB_HOST||'127.0.0.1',port:Number(process.env.DB_PORT||3306),
  user:process.env.DB_USER,password:process.env.DB_PASSWORD,database:process.env.DB_NAME||'reweave',charset:'utf8mb4',connectionLimit:4})
}else{
 const {DatabaseSync}=await import('node:sqlite')
 mkdirSync('data',{recursive:true})
 db=new DatabaseSync(process.env.SQLITE_FILE||'data/reweave.sqlite')
 db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;')
}
// Keep all mutations in one transaction, including stock and order changes.
let queue=Promise.resolve()
export function transaction(fn){
 if(isMysql)return execute(fn)
 const result=queue.then(()=>execute(fn))
 queue=result.catch(()=>{})
 return result
}
async function execute(fn){
 const c=isMysql?await db.getConnection():db
 const sql=async(q,params=[])=>{
  if(isMysql)return (params.length ? await c.execute(q,params) : await c.query(q))[0]
  const stmt=c.prepare(q)
  return /^SELECT/i.test(q)?stmt.all(...params):stmt.run(...params)
 }
 try{
  await sql(isMysql?'START TRANSACTION':'BEGIN IMMEDIATE')
  const result=await fn(sql)
  await sql('COMMIT')
  return result
 }catch(e){await sql('ROLLBACK');throw e}
 finally{if(isMysql)c.release()}
}
export const lock=isMysql?' FOR UPDATE':''
const schema=[
 'bins(id VARCHAR(20) PRIMARY KEY, name VARCHAR(90) UNIQUE, address VARCHAR(180), installed VARCHAR(12), planned VARCHAR(12), active INT)',
 'batches(id VARCHAR(20) PRIMARY KEY, binId VARCHAR(20), day VARCHAR(12), qty INT, weight DOUBLE, FOREIGN KEY(binId) REFERENCES bins(id))',
 'images(id VARCHAR(20) PRIMARY KEY, content LONGTEXT)',
 'items(id VARCHAR(20) PRIMARY KEY, batchId VARCHAR(20), name VARCHAR(100), source VARCHAR(30), brand VARCHAR(100), material VARCHAR(150), color VARCHAR(80), spec VARCHAR(300), inspection VARCHAR(30), route VARCHAR(30), price INT, stock INT, photo VARCHAR(40), created BIGINT, FOREIGN KEY(batchId) REFERENCES batches(id))',
 'requests(id VARCHAR(20) PRIMARY KEY, itemId VARCHAR(20), route VARCHAR(30), title VARCHAR(150), customer VARCHAR(60), phone VARCHAR(20), details TEXT, photo VARCHAR(40), qty INT, total BIGINT, stage VARCHAR(40), reply TEXT, created BIGINT, FOREIGN KEY(itemId) REFERENCES items(id))',
 'history(id VARCHAR(20) PRIMARY KEY, requestId VARCHAR(20), stage VARCHAR(40), stamp BIGINT, FOREIGN KEY(requestId) REFERENCES requests(id))',
 'members(id VARCHAR(20) PRIMARY KEY, email VARCHAR(190) UNIQUE NOT NULL, kind VARCHAR(12) NOT NULL, name VARCHAR(60), company VARCHAR(60), phone VARCHAR(20), secret VARCHAR(200) NOT NULL, created BIGINT)',
 'request_members(requestId VARCHAR(20) PRIMARY KEY, memberId VARCHAR(20) NOT NULL, FOREIGN KEY(requestId) REFERENCES requests(id), FOREIGN KEY(memberId) REFERENCES members(id))',
 'saved_designs(id VARCHAR(20) PRIMARY KEY, memberId VARCHAR(20) NOT NULL, kind VARCHAR(30), tone VARCHAR(30), prompt VARCHAR(480), source VARCHAR(30), photo VARCHAR(20) UNIQUE NOT NULL, created BIGINT, FOREIGN KEY(memberId) REFERENCES members(id), FOREIGN KEY(photo) REFERENCES images(id))',
 'favorites(memberId VARCHAR(20), itemId VARCHAR(20), PRIMARY KEY(memberId,itemId), FOREIGN KEY(memberId) REFERENCES members(id), FOREIGN KEY(itemId) REFERENCES items(id))',
 'cart_lines(memberId VARCHAR(20), itemId VARCHAR(20), qty INT, PRIMARY KEY(memberId,itemId), FOREIGN KEY(memberId) REFERENCES members(id), FOREIGN KEY(itemId) REFERENCES items(id))',
 'order_costs(requestId VARCHAR(20) PRIMARY KEY, amount BIGINT NOT NULL, FOREIGN KEY(requestId) REFERENCES requests(id))',
 'fabric_sizes(itemId VARCHAR(20) PRIMARY KEY, cmW INT, cmH INT, fabric VARCHAR(30), shade VARCHAR(30), quality VARCHAR(30), FOREIGN KEY(itemId) REFERENCES items(id))',
 'tailoring_plans(requestId VARCHAR(20) PRIMARY KEY, snapshot TEXT, assigned TEXT, FOREIGN KEY(requestId) REFERENCES requests(id))',
 'draft_options(designId VARCHAR(20) PRIMARY KEY, optionsJson TEXT, FOREIGN KEY(designId) REFERENCES saved_designs(id) ON DELETE CASCADE)',
 'fabric_specs(itemId VARCHAR(20) PRIMARY KEY, mode VARCHAR(12), width INT, height INT, family VARCHAR(30), FOREIGN KEY(itemId) REFERENCES items(id))',
 'fabric_cuts(requestId VARCHAR(20) PRIMARY KEY, width INT, height INT, originalWidth INT, originalHeight INT)',
 'fabric_remnant_stock(itemId VARCHAR(20) PRIMARY KEY, qty INT)',
 'cart_sizes(memberId VARCHAR(20),itemId VARCHAR(20),width INT,height INT,PRIMARY KEY(memberId,itemId),FOREIGN KEY(memberId,itemId) REFERENCES cart_lines(memberId,itemId) ON DELETE CASCADE)',
 'event_lines(requestId VARCHAR(20), itemId VARCHAR(20), unitPrice INT NOT NULL, PRIMARY KEY(requestId,itemId), FOREIGN KEY(requestId) REFERENCES requests(id), FOREIGN KEY(itemId) REFERENCES items(id))',
 'home_pickups(id VARCHAR(20) PRIMARY KEY, memberId VARCHAR(20), customer VARCHAR(60) NOT NULL, phone VARCHAR(20) NOT NULL, address VARCHAR(180) NOT NULL, addressDetail VARCHAR(100), preferredDay VARCHAR(12) NOT NULL, preferredSlot VARCHAR(30) NOT NULL, estimatedQty INT NOT NULL, materialList TEXT NOT NULL, notes TEXT, stage VARCHAR(30) NOT NULL, confirmedDay VARCHAR(12), confirmedSlot VARCHAR(30), reply TEXT, batchId VARCHAR(20) UNIQUE, created BIGINT NOT NULL, updated BIGINT NOT NULL, FOREIGN KEY(memberId) REFERENCES members(id), FOREIGN KEY(batchId) REFERENCES batches(id))',
 'pickup_history(id VARCHAR(20) PRIMARY KEY, pickupId VARCHAR(20) NOT NULL, stage VARCHAR(30), message TEXT, stamp BIGINT NOT NULL, FOREIGN KEY(pickupId) REFERENCES home_pickups(id))',
 'settings(k VARCHAR(30) PRIMARY KEY, val VARCHAR(50))'
]
export async function init(){
 await transaction(async sql=>{
  for(const row of schema)await sql('CREATE TABLE IF NOT EXISTS '+row+(isMysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':''))
 })
 await transaction(async sql=>{
  if((await sql("SELECT * FROM settings WHERE k='seeded'")).length)return
  await sql("INSERT INTO settings VALUES('seeded',?)",[demo?'demo':'empty'])
  if(!demo)return
  for(const row of [['B01','대연 캠퍼스','부산 남구 · 학생회관 서편'],['B02','광안 커뮤니티센터','부산 수영구 · 1층 주차장'],['B03','전포 마을공방','부산 부산진구 · 정문 옆']])
   await sql("INSERT INTO bins VALUES(?,?,?,?,?,1)",[...row,today(),''])
  await sql('INSERT INTO batches VALUES(?,?,?,?,?)',['LOT-01','B01',today(),15,8.4])
  const examples=[
   ['워시드 데님 원단 3종','fabric','데님','인디고','각 45 × 60 cm · 세 가지 농도의 데님을 한 장씩 구성했어요.',3500,1,'s0'],
   ['빈티지 코튼 워크 재킷','resale','면','올리브','M · 가슴 단면 56 cm, 총장 69 cm · 세탁 및 단추 검수 완료',22000,1,'s1'],
   ['체크 패치워크 파우치','life','면','네이비','20 × 14 cm · 크기와 안감 변경 가능',15000,2,'s2'],
   ['내추럴 코튼 패브릭 키트','kit','면','혼합','25 × 25 cm · 스트라이프와 체크 등 6종',3900,1,'s3'],
   ['내추럴 재생 울 원료','wool','울','아이보리 · 그레이','색상별 납품 · 부자재 제거 후 중량 기준',8500,1,'s4'],
   ['가든 패브릭 가랜드','event','면','블루','3 m × 2줄 · 제품 판매, 설치비 별도 협의',22000,4,'s5'],
   ['네이비 셔츠','custom','폴리에스터','남색','등판 50 × 65 cm · 세척 완료',0,1,''],
   ['혼방 니트','pending','','그레이','목 라벨 없음',0,0,''],
   ['블루 데님 재킷','custom','데님','블루','등판 80 × 90 cm · 세척 완료',0,1,''],
   ['블랙 코튼 셔츠','custom','면','블랙','몸판 82 × 58 cm · 부분 보강 필요',0,1,''],
   ['데님 팬츠','camera','','블루','라벨 손상',0,0,'']
  ]
  for(const [i,[name,r,mat,color,spec,price,stock,photo]] of examples.entries()){
   const manual=['resale','custom','pending'].includes(r)
   const key=id()
   await sql('INSERT INTO items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',[key,'LOT-01',name,manual?'카메라 미판독':r==='camera'?'라벨 없음':'상표 확인','',mat,color,spec,
   r==='resale'?'온전함':r==='pending'||r==='camera'?'대기':'가공 가능',r,price,stock,photo,Date.now()-i*1000])
   if(r==='custom'){
    const sizes={'네이비 셔츠':[50,65,'폴리에스터','네이비','양호'],'블루 데님 재킷':[80,90,'데님','블루','양호'],'블랙 코튼 셔츠':[82,58,'면','블랙','보강 필요']}
    await sql('INSERT INTO fabric_sizes VALUES(?,?,?,?,?,?)',[key,...sizes[name]])
   }
  }
 })
 await transaction(sql=>migrate24(sql))
 if(demo)await transaction(sql=>installCatalog(sql,id,lock))
}
export async function closeDb(){if(isMysql)await db.end();else db.close()}

