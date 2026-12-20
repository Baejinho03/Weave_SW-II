// 선별용 코드와 고객 화면에서 함께 쓰는 활용 기준
export const routes = {
 fabric: ['원단 판매','원단','장','사용 가능한 가로·세로 길이와 소재를 확인해 원단 그대로 판매합니다.'],
 kit: ['업사이클링 원단 키트','원단 키트','세트','세탁 후 용도와 색상에 맞춰 재단한 원단을 묶어 판매합니다.'],
 fiber: ['재생 섬유 원료 B2B','기업 공급','kg','소재, 중량 및 검수 등급을 확인하고 재활용 업체에 공급합니다.'],
 life: ['맞춤 생활용품','생활용품','개','보유 원단과 실측 크기를 확인해 수납용품과 소품을 제작합니다.'],
 event: ['행사 장식 판매','행사용 판매','세트','행사 공간에 맞는 장식 제품을 구매하고 배송·수령합니다.'],
 wool: ['K-프라토 재생 울','기업 공급','kg','울 함량과 색상별로 모아 방적 업체에 공급합니다. 함량 미확인분은 구분합니다.'],
 denim: ['데님 단열 보냉 라이너','기업 공급','개','데님을 단열 충전재로 활용합니다. 데님 여부와 실제 성능을 별도로 확인합니다.'],
 resale: ['검수 의류 재판매','중고 의류','벌','직원이 직접 확인한 온전한 옷을 한 벌씩 판매합니다.'],
 custom: ['주문 제작용 소재','맞춤 제작','점','고객 시안을 검토한 뒤 제작에 사용할 수 있는 옷을 배정합니다.'],
 reject: ['사용 부적합','처리 보류','점','오염이나 손상이 심한 의류를 판매와 제작에서 제외합니다.']
}
export const selected = ['fabric','kit','fiber','life','event','wool','denim']
export const quoteRoutes = ['life','custom','wool','denim','fiber']
export const pipelines = {
 sale:['접수','주문 확정','배송 중','완료'],
 event:['접수','주문 확정','배송 중','완료'],
 custom:['접수','견적 제안','견적 승인','제작 중','배송 중','완료'],
 b2b:['접수','견적 제안','견적 승인','납품 중','완료']
}
export const pipeline = r=>pipelines[r==='event'?'event':['custom','life'].includes(r)?'custom':quoteRoutes.includes(r)?'b2b':'sale']
export function grade(route,material){
 const pct = (names)=>{const m=material.match(new RegExp('(?:'+names+')\\s*([0-9]+(?:\\.[0-9]+)?)\\s*%', 'i'));return m&&+m[1]<=100?+m[1]:null}
 if(route==='denim')return pct('면|cotton')>=90?'면 90% 이상 · 라벨 확인':'일반 등급'
 if(route==='wool')return pct('울|모|wool')===null?'함량 미확인':'울 '+pct('울|모|wool')+'% · 라벨 확인'
 return ''
}
