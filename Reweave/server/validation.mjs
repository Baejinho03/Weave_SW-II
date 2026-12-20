import {id} from './database.mjs'
import {materialClass} from '../materials.mjs'
export function fail(message,status=400){throw Object.assign(new Error(message),{status})}
export function classify(value){
 const mat=materialClass(value)
 if(!mat)fail('소재는 면, 폴리에스터, 데님, 울, 실크 중 하나만 선택할 수 있습니다.')
 return mat
}
export function str(value,max=100,required=true){
 const s=typeof value==='string'?value.trim():''
 if((required&&!s)||s.length>max)fail('필수 항목과 입력 길이를 확인해 주세요.')
 return s
}
export function num(value,max=100000000,min=1){
 const n=Number(value)
 if(!Number.isSafeInteger(n)||n<min||n>max)fail('수량과 금액을 확인해 주세요.')
 return n
}
export function date(s){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)fail('날짜를 확인해 주세요.')
 return s
}
export function contact(value){
 const tel=str(value,20).replace(/[- ]/g,'')
 if(!/^\d{9,11}$/.test(tel))fail('연락처는 숫자 9~11자리로 입력하세요.')
 return tel
}
export async function saveImage(sql,data){
 if(!data)return ''
 if(typeof data!=='string'||data.length>4200000||!/^data:image\/(jpeg|png|webp);base64,[a-zA-Z0-9+/]+=*$/.test(data))fail('3MB 이내의 JPG, PNG, WebP 이미지를 선택하세요.')
 const key=id()
 await sql('INSERT INTO images VALUES(?,?)',[key,data])
 return key
}
