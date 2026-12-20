import {randomBytes,scrypt,timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {transaction,id,lock} from './database.mjs'
import {fabricPolicy} from '../fabric-pricing.mjs'
import {parseSpec} from './tailoring.mjs'
import {selected} from '../model.mjs'
import {supportedMaterial} from '../materials.mjs'
import {colors} from '../src/colors.mjs'
import {fail,str,contact,num,saveImage} from './validation.mjs'

const derive=promisify(scrypt)
const hash=(password,salt)=>derive(password,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024})
export const memberPaths=['quoteFile','profile','favorite','cart','saveDesign','removeDesign','loadDesign']
function profile(b,kind){
 return [str(b.name,60),kind==='business'?str(b.company,60):'',contact(b.phone)]
}
export async function authenticate(path,b){
 const email=str(b.email,190).toLowerCase()
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail('이메일 주소를 확인하세요.')
 if(typeof b.password!=='string'||b.password.length<8||b.password.length>128)fail('비밀번호는 8~128자로 입력하세요.')
 if(path==='signup'){
  if(!['personal','business'].includes(b.kind))fail('회원 유형을 확인하세요.')
  const fields=profile(b,b.kind)
  const key=id(),salt=randomBytes(16).toString('hex')
  const secret=salt+':'+(await hash(b.password,salt)).toString('hex')
  try{
   await transaction(sql=>sql('INSERT INTO members VALUES(?,?,?,?,?,?,?,?)',[key,email,b.kind,...fields,secret,Date.now()]))
  }catch(e){
   if(/UNIQUE|DUP/.test(e.code+e.message))fail('이미 사용 중인 이메일입니다.',409)
   throw e
  }
  return key
 }
 const [user]=await transaction(sql=>sql('SELECT id,secret FROM members WHERE email=?',[email]))
 const [salt,digest]=user?user.secret.split(':'):[randomBytes(16).toString('hex'),'00'.repeat(64)]
 const derived=await hash(b.password,salt)
 if(!timingSafeEqual(derived,Buffer.from(digest,'hex'))||!user)fail('이메일 또는 비밀번호를 확인하세요.',401)
 return user.id
}
export async function account(sql,key){
 const [member]=await sql('SELECT id,email,kind,name,company,phone FROM members WHERE id=?',[key])
 if(!member)fail('다시 로그인하세요.',401)
 const items='SELECT i.id,i.name,i.photo,i.route,i.material,i.spec,i.color,i.stock,i.price,i.brand'
 member.favorites=await sql(items+' FROM items i JOIN favorites f ON f.itemId=i.id WHERE f.memberId=?',[key])
 member.cart=await sql(items+',c.qty,s.width,s.height FROM items i JOIN cart_lines c ON c.itemId=i.id LEFT JOIN cart_sizes s ON s.memberId=c.memberId AND s.itemId=c.itemId WHERE c.memberId=?',[key])
 member.favorites=member.favorites.filter(x=>supportedMaterial(x.material)&&[...selected,'resale'].includes(x.route))
 member.cart=member.cart.filter(x=>supportedMaterial(x.material)&&[...selected,'resale'].includes(x.route))
 member.orders=await sql('SELECT r.id,r.itemId,r.title,r.photo,r.stage,r.route,r.qty,r.total,r.created FROM requests r JOIN request_members m ON r.id=m.requestId WHERE m.memberId=? ORDER BY r.created DESC',[key])
 member.designs=await sql('SELECT * FROM saved_designs WHERE memberId=? ORDER BY created DESC',[key])
 return member
}
export async function memberAction(sql,path,b,key){
 const [user]=await sql('SELECT kind FROM members WHERE id=?'+lock,[key])
 if(!user)fail('다시 로그인하세요.',401)
 if(path==='quoteFile'){
  if(user.kind!=='business')fail('기업 회원용 기능입니다.',403)
  const [o]=await sql('SELECT r.id,r.title,r.qty,r.customer,r.total,r.route,r.reply,r.stage FROM requests r JOIN request_members rm ON r.id=rm.requestId WHERE rm.memberId=? AND r.id=?',[key,str(b.id,20)])
  if(!o?.reply||!o.total||['취소','접수'].includes(o.stage))fail('발행된 견적을 찾을 수 없습니다.',404)
  return o
 }
 if(path==='profile'){
  await sql('UPDATE members SET name=?,company=?,phone=? WHERE id=?',[...profile(b,user.kind),key])
 }else if(path==='favorite'||path==='cart'){
  const item=str(b.id,20)
  const [x]=await sql('SELECT route,stock,material FROM items WHERE id=?'+lock,[item])
  if(!x||!supportedMaterial(x.material)||![...selected,'resale'].includes(x.route))fail('마켓 상품을 확인하세요.')
  if(path==='favorite'){
   await sql('DELETE FROM favorites WHERE memberId=? AND itemId=?',[key,item])
   if(b.active===true)await sql('INSERT INTO favorites VALUES(?,?)',[key,item])
  }else{
   const qty=num(b.qty,10000,0)
   const [spec]=await sql('SELECT * FROM fabric_specs WHERE itemId=?',[item])
   if(qty&&spec?.mode==='weight'&&qty<fabricPolicy.minWeightUnits)fail('최소 500g부터 담을 수 있어요.')
   if(qty>x.stock)fail('남은 재고를 확인해 주세요.',409)
   await sql('DELETE FROM cart_lines WHERE memberId=? AND itemId=?',[key,item])
   if(qty)await sql('INSERT INTO cart_lines VALUES(?,?,?)',[key,item,qty])
   if(qty&&spec?.mode==='size')await sql('INSERT INTO cart_sizes VALUES(?,?,?,?)',[key,item,num(b.width,spec.width,fabricPolicy.minSize),num(b.height,spec.height,fabricPolicy.minSize)])
  }
 }else if(path==='saveDesign'){
  if(!['토트백','파우치','앞치마','벽걸이 수납함','기타'].includes(b.kind)||!colors.some(c=>c.label===b.tone)||!['직접 첨부','AI 생성','간편 시안'].includes(b.source))fail('시안 정보를 확인하세요.')
  if(!b.image)fail('먼저 시안을 만들어 주세요.')
  const design=id()
  await sql('INSERT INTO saved_designs VALUES(?,?,?,?,?,?,?,?)',[design,key,b.kind,b.tone,str(b.prompt,480),b.source,await saveImage(sql,b.image),Date.now()])
  if(b.spec)await sql('INSERT INTO draft_options VALUES(?,?)',[design,JSON.stringify(parseSpec({...b.spec,kind:b.kind,tone:b.tone}))])
  return {id:design}
 }else{
  const [design]=await sql('SELECT * FROM saved_designs WHERE id=? AND memberId=?',[str(b.id,20),key])
  if(!design)fail('시안을 찾을 수 없습니다.',404)
  if(path==='loadDesign')return {...design,options:JSON.parse((await sql('SELECT optionsJson FROM draft_options WHERE designId=?',[design.id]))[0]?.optionsJson||'null'),image:(await sql('SELECT content FROM images WHERE id=?',[design.photo]))[0].content}
  await sql('DELETE FROM saved_designs WHERE id=?',[design.id])
  await sql('DELETE FROM images WHERE id=?',[design.photo])
 }
 return {}
}
