// Offline pattern preview. This renderer never calls an AI service.
import {sketchPalette} from './colors.mjs'
import {analyzeDesign} from './design-spec.mjs'
export function sketch(kind,prompt,palette,variant=0,size=800,design=analyzeDesign({kind,tone:palette.base.label,description:prompt})){
 const canvas=document.createElement('canvas')
 canvas.width=canvas.height=size
 const c=canvas.getContext('2d')
 c.scale(size/800,size/800)
 c.fillStyle='#f1eee8';c.fillRect(0,0,800,800)
 const pal=sketchPalette(palette)
 const accents=design.accents.map(color=>color.hex)
 const handle=design.parts.find(p=>p.type==='handle'&&!p.negative)
 const zipper=design.parts.find(p=>p.type==='zipper'&&!p.negative)
 const path=(d,col,w=0)=>{const p=new Path2D(d);if(w){c.strokeStyle=col;c.lineWidth=w;c.stroke(p)}else{c.fillStyle=col;c.fill(p)}}
 const bag=kind==='토트백',pouch=kind==='파우치',apron=kind==='앞치마'
 const shape=bag?'M130 282H670L636 691Q635 710 615 710H185Q166 710 164 691Z':pouch?'M102 230H698L710 536Q710 573 684 573H116Q90 573 90 536Z':apron?'M288 165H512Q510 317 634 340L668 730H132L166 340Q290 317 288 165Z':'M153 96H647V702H153Z'
 // Resize the overall diagram around the center to approximate finished-body proportions.
 if(design.width>0&&design.height>0){
  const ratio=design.width/design.height,original=bag?540/428:pouch?620/343:apron?536/565:494/606
  c.translate(400,400);c.scale(Math.max(.28,Math.min(1,ratio/original)),Math.max(.28,Math.min(1,original/ratio)));c.translate(-400,-400)
 }
 c.lineJoin='round'
 if((bag||apron)&&!design.parts.some(p=>p.type==='handle'&&p.negative)){
 const h=bag?'M274 287V198C274 28 526 28 526 198V287':'M310 167Q400 -50 490 167'
 path(h,handle?.color?.hex||pal[0],42);path(h,handle?.color?.hex||pal[1],33)
 }
 c.shadowColor='#1c1c2644';c.shadowBlur=28;c.shadowOffsetY=16
 path(shape,pal[0]);c.shadowColor='transparent'
 c.save();c.clip(new Path2D(shape))
 const step=design.pattern==='check'?58:design.pattern==='stripe'?48:145
 if(design.pattern&&design.pattern!=='solid')for(let i=0;i<18;i++)for(let j=0;j<18;j++){
  const stripe=design.pattern==='stripe'
  const index=stripe?i:i*3+j*5+variant+(i*j%3)
  c.fillStyle=pal[index%pal.length]
  c.fillRect(i*step,j*step,step,step)
  if(design.pattern==='patchwork'){c.setLineDash([6,5]);c.strokeStyle='#fcf8eb99';c.lineWidth=2;c.strokeRect(i*step+5,j*step+5,step-10,step-10)}
 }
 c.setLineDash([])
 if(pouch&&!design.parts.some(p=>p.type==='zipper'&&p.negative)){path('M80 247H720',zipper?.color?.hex||pal[0],28);c.setLineDash([3,4]);path('M80 247H720',zipper?.color?'#eeeeee':pal[1],7);c.setLineDash([])}
 if(accents.length){
  const top=bag?300:pouch?265:apron?185:116
  const height=Math.min(20,44/accents.length)
  accents.forEach((color,i)=>{
   c.fillStyle=color
   c.fillRect(0,top+i*(height+2),800,height)
  })
 }
 const pocket=design.pocket
 const requestedPockets=design.parts.filter(p=>p.type==='pocket')
 if((pocket&&!pocket.negative)||(!requestedPockets.length&&kind==='벽걸이 수납함')){
 const wide=pocket?.size==='large'?324:pocket?.size==='small'?148:236
 const top=pouch?335:bag?395:apron?408:290, bottom=top+(pocket?.size==='large'?202:pocket?.size==='small'?102:156)
 const d=kind==='벽걸이 수납함'?'M170 275H630V444H170ZM170 475H630V673H170Z':`M${400-wide/2} ${top}H${400+wide/2}V${bottom-26}L400 ${bottom}L${400-wide/2} ${bottom-26}Z`
 path(d,pocket?.color?.hex||pal[1]);path(d,'#00000035',3);c.setLineDash([7,5]);path(d,'#eee3d7',3);c.setLineDash([])
 }
 for(let i=0;i<800;i+=3){c.fillStyle='#ffffff12';c.fillRect(0,i,800,1);c.fillStyle='#00000010';c.fillRect(i,0,1,800)}
 c.restore();path(shape,pal[0],5)
 if(pouch&&!design.parts.some(p=>p.type==='zipper'&&p.negative))path('M140 246L118 320',zipper?.color?.hex||accents[0]||pal[2],16)
 return canvas.toDataURL('image/jpeg',.92)
}
