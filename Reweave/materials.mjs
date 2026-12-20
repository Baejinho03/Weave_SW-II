// Camera classification labels (not laboratory composition measurements).
export const materials = Object.freeze(['면','폴리에스터','데님','울','실크'])
const aliases=[
 ['면',/^(?:면|순면|코튼|cotton)(?:\s*\d+(?:\.\d+)?\s*%)?$/i],
 ['폴리에스터',/^(?:폴리에스터|폴리|polyester)(?:\s*\d+(?:\.\d+)?\s*%)?$/i],
 ['데님',/^(?:데님|청바지|denim)$/i],
 ['울',/^(?:울|양모|모직|wool)(?:\s*\d+(?:\.\d+)?\s*%)?$/i],
 ['실크',/^(?:실크|견|silk)(?:\s*\d+(?:\.\d+)?\s*%)?$/i]
]
export function materialClass(value){
 if(typeof value!=='string')return ''
 const s=value.trim().replace(/\s*추정(?:\s*·\s*함량 미확인)?$/,'').trim()
 return aliases.find(([,re])=>re.test(s))?.[0]||''
}
export const supportedMaterial=value=>materials.includes(value)
