import {typeOfProduct,swatches} from './venue.mjs'

export function canvas(w,h){
 const c=document.createElement('canvas')
 c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h))
 return c
}
export async function loadPhoto(url){
 const img=new Image()
 img.src=url
 await img.decode()
 return img
}
export function snapshot(source,max=1600){
 const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height
 if(!w||!h)throw Error('화면이 준비되면 다시 시도하세요.')
 const scale=Math.min(1,max/Math.max(w,h)),out=canvas(w*scale,h*scale)
 const c=out.getContext('2d')
 c.fillStyle='#fff';c.fillRect(0,0,out.width,out.height)
 c.drawImage(source,0,0,out.width,out.height)
 return out
}
function rect(c,color,...args){c.fillStyle=color;c.fillRect(...args)}
function polygon(c,color,...pts){
 c.fillStyle=color;c.beginPath()
 for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
 c.closePath();c.fill()
}
function gradient(c,x,y,x2,y2,shades){
 const g=c.createLinearGradient(x,y,x2,y2)
 shades.forEach((s,i)=>g.addColorStop(i/(shades.length-1),s))
 return g
}
// Local sample room, for rehearsing a layout without uploading a venue.
export function sampleRoom(){
 const out=canvas(1280,840),c=out.getContext('2d')
 rect(c,gradient(c,0,0,1280,260,['#fcf7eb','#f1ebdf','#d9cbbb']),0,0,1280,840)
 rect(c,gradient(c,0,584,0,840,['#ac8767','#ddbb95']),0,584,1280,260)
 for(let i=0;i<25;i++){
  const x=i*60-80
  polygon(c,'#604c3928',x,584,x+1,584,(x-640)*2+642,840,(x-640)*2+640,840)
 }
 rect(c,'#fff8e8',0,566,1280,18)
 polygon(c,'#fffce860',0,258,1150,494,1280,620,1280,755,0,456)
 for(const x of [18,145]){
  rect(c,'#c5b7a7',x,54,120,465)
  rect(c,gradient(c,0,60,0,520,['#b5d4ed','#f9fbf8','#95b297','#719276']),x+6,60,111,450)
  for(const y of [210,366])rect(c,'#fef7e9',x+6,y,112,9)
  rect(c,'#fdf7ed',x+59,60,5,450)
 }
 rect(c,'#fffdf6',0,517,279,16)
 for(const x of [350,925]){
  rect(c,'#564536',x,0,3,76)
  polygon(c,'#947657',x-14,74,x+14,74,x+63,118,x-63,118)
  rect(c,'#ffe6ad',x-56,118,112,5)
 }
 c.save()
 c.translate(1140,590)
 for(let i=0;i<17;i++){
  const x=Math.sin(i*3.5)*90,y=-150-i*14
  c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(x*.35,y,x,y);c.strokeStyle='#4c6848';c.lineWidth=3;c.stroke()
  c.beginPath();c.ellipse(x,y,20,53,x<0?-.99:.99,0,Math.PI*2);c.fillStyle=['#33583f','#638453','#789060','#526f45'][i%4];c.fill()
 }
 polygon(c,'#c88961',-66,-81,66,-81,50,36,-50,36);rect(c,'#ad6746',-71,-87,142,18);c.restore()
 c.fillStyle='#50392230';c.beginPath();c.ellipse(660,745,455,52,0,0,Math.PI*2);c.fill()
 for(const x of [255,973])rect(c,'#815538',x,599,39,146)
 polygon(c,'#e3ba90',286,507,982,507,1054,601,209,601)
 rect(c,gradient(c,0,600,0,651,['#bb8454','#99663d']),209,600,845,41)
 return out
}
const template={garland:[.5,.12,.85],backdrop:[.5,.43,.31],runner:[.49,.704,.55],banner:[.765,.413,.18],other:[.265,.38,.17]}
export function layoutFor(x){
 const [left,top,scale]=template[typeOfProduct(x.name)]
 return {left,top,scale,angle:0}
}
function fabric(c,x,y,w,h,pal){
 for(let i=0;i<6;i++)for(let j=0;j<6;j++){
  const u=x+w*i/6,v=y+h*j/6
  rect(c,pal[(i*13+j*7+i*j)%4],u,v,w/6+.5,h/6+.5)
  c.strokeStyle='#ffffff90';c.lineWidth=1;c.setLineDash([2,3])
  c.strokeRect(u+2,v+2,w/6-4,h/6-4)
 }
 c.setLineDash([])
 for(let i=0;i<7;i++)rect(c,gradient(c,x+i*w/7,0,x+(i+1)*w/7,0,['#00000017','#ffffff22','#151c2917']),x+i*w/7,y,w/7,h)
}
function piece(c,kind,pal,pic){
 c.save()
 c.shadowColor='#1b172342';c.shadowBlur=9;c.shadowOffsetY=7
 if(kind==='garland'){
  for(let r=0;r<2;r++){
   const y=x=>r*47+40*(1-x*x/250000)-50
   c.strokeStyle='#886645';c.lineWidth=2;c.beginPath()
   for(let x=-500;x<=500;x+=5)c.lineTo(x,y(x))
   c.stroke()
   for(let i=0;i<16;i++){
    const a=-493+62*i,b=a+51
    polygon(c,pal[(i+r*2)%4],a,y(a),b,y(b),a+25,y(a+25)+46)
   }
  }
 }else if(kind==='backdrop'){
  rect(c,'#685545',-534,-502,1068,13)
  c.shadowColor='transparent';fabric(c,-500,-490,1000,980,pal)
 }else if(kind==='runner'){
  for(let i=0;i<4;i++){
   const x=-442+i*295
   polygon(c,pal[i%4],x*.82-43,-108,x*.82+43,-108,x+57,11,x-57,11)
   rect(c,pal[i%4],x-57,10,114,108)
   rect(c,'#0e223535',x-57,10,114,108)
   rect(c,'#fffc',x-57,91,114,7)
  }
 }else if(kind==='banner'){
  for(let i=0;i<3;i++){
   const x=-493+i*350
   rect(c,'#685545',x-14,-580,311,17)
   const color=pal[(i+1)%4]
   polygon(c,color,x,-568,x+284,-568,x+284,490,x+142,585,x,490)
   rect(c,pal[i],x+36,-496,212,30);rect(c,pal[i],x+36,382,212,30)
   c.beginPath();c.arc(x+142,-58,88,0,Math.PI*2);c.fillStyle=pal[i];c.fill()
  }
 }else if(pic)c.drawImage(pic,-500,-500,1000,1000)
 else fabric(c,-500,-400,1000,800,pal)
 c.restore()
}
export function compose(room,items,poses,opts,pics){
 const out=snapshot(room),c=out.getContext('2d')
 let pal=swatches[opts.tone]
 if(opts.mood==='컬러풀')pal=[pal[0],'#d9714a','#e9b05c','#638d73']
 if(opts.mood==='미니멀')pal=[pal[0],pal[2],pal[0],pal[2]]
 if(opts.mood==='빈티지')pal=[pal[0],'#ad7156','#d1af8a',pal[3]]
 for(const kind of ['backdrop','banner','other','runner','garland']){
  for(const x of items.filter(i=>typeOfProduct(i.name)===kind)){
   const p=poses[x.id]||layoutFor(x),scale=Math.min(out.width,out.height*1.52)*p.scale/1000
   c.save();c.translate(out.width*p.left,out.height*p.top);c.rotate(p.angle*Math.PI/180);c.scale(scale,scale)
   piece(c,kind,pal,pics[x.id]);c.restore()
  }
 }
 return out
}
export async function productPhoto(x){
 if(!x.photo)return null
 if(x.photo==='s5'){
  const img=await loadPhoto('/collection.png'),out=canvas(384,384)
  const w=img.naturalWidth/3
  out.getContext('2d').drawImage(img,img.width-w,img.height-w,w,w,0,0,384,384)
  return out
 }
 return loadPhoto('/api/image?id='+encodeURIComponent(x.photo))
}
export function references(room,guide,items,pics){
 const sheet=canvas(480,480),c=sheet.getContext('2d')
 rect(c,'#fff',0,0,480,480)
 const d=items.length>1?240:480
 items.forEach((x,i)=>{
  const pic=pics[x.id]
  if(pic)c.drawImage(pic,i%2*d,Math.floor(i/2)*d,d,d)
  else{c.save();c.translate(i%2*d+d/2,Math.floor(i/2)*d+d/2);c.scale(d/1050,d/1050);piece(c,typeOfProduct(x.name),swatches['블루']);c.restore()}
 })
 return [room,guide,sheet].map(pic=>snapshot(pic,480).toDataURL('image/jpeg',.9))
}
