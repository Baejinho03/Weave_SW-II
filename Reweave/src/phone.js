// The async Clipboard API can be unavailable over local HTTP.
export async function copyReceipt(text,notify){
  try{
    if(navigator.clipboard?.writeText){
      await navigator.clipboard.writeText(text)
      return notify('접수번호를 복사했습니다.')
    }
  }catch{}
  const target=document.querySelector('.receipt-number')
  if(target){
    const selection=window.getSelection()
    if(selection){
      const range=document.createRange()
      range.selectNodeContents(target)
      selection.removeAllRanges()
      selection.addRange(range)
      try{if(document.execCommand('copy'))return notify('접수번호를 복사했습니다.')}catch{}
    }
  }
  notify('접수번호를 길게 눌러 복사하세요.')
}

function asData(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader()
    reader.onload=()=>resolve(reader.result)
    reader.onerror=()=>reject(Error('사진을 읽지 못했어요. 다른 사진을 선택하세요.'))
    reader.readAsDataURL(file)
  })
}
export async function photoData(file){
  if(file.size>25*1024*1024)throw Error('25MB 이하 사진을 선택하세요.')
  const url=URL.createObjectURL(file)
  try{
    const img=new Image()
    img.src=url
    try{await img.decode()}catch{throw Error('이 기기에서 열 수 없는 사진입니다. JPG, PNG 또는 WebP로 저장 후 첨부하세요.')}
    if(file.size<=3000000 && ['image/jpeg','image/png','image/webp'].includes(file.type))
      return await asData(file)
    const canvas=document.createElement('canvas')
    const scale=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight))
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale))
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale))
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    for(const quality of [.88,.73,.55]){
      const jpeg=canvas.toDataURL('image/jpeg',quality)
      if(jpeg.startsWith('data:image/jpeg;base64,')&&jpeg.length<=4000000)return jpeg
    }
    throw Error('사진을 3MB 이하로 줄여서 다시 선택하세요.')
  }finally{URL.revokeObjectURL(url)}
}
