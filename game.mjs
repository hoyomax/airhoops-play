// The native skin IDs are stable, including the two classic balls.
export const balls=Object.freeze({0:'00B',1:'01A',5:'05C',6:'06A',8:'08B',9:'09B',22:'classic',23:'xmas'})
export const free=Object.freeze(Object.keys(balls).map(Number))
export const relics=Object.freeze({
 1:['空心回声','空心后再连中一球，加 1 分'],
 2:['弹珠汽水','擦筐或打板进球，加 1 分'],
 5:['顺风发条','连续命中两球，加 3 秒']
})
export const key='airhoops.webxr.trial.3.v1'
export const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x))
export function restore(data){
 const valid=(n,hi)=>Number.isInteger(n)&&n>=0&&n<=hi?n:0
 const cleared=valid(data?.cleared,3)
 return {cleared,stage:Math.min(cleared,valid(data?.stage,2))}
}

