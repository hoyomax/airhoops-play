// The public build groups small files to reduce requests on headset networks.
// Local development still reads the same assets individually.
const packs=globalThis.document?.getElementById('court-packs')
const urls=new Map()
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const loading=globalThis.document?.getElementById('loading')
async function read(url,length,attempts=4){
 for(let index=0;index<attempts;index++){
   const controller=new AbortController()
   const timeout=setTimeout(()=>controller.abort(),20000)
   try{
     const response=await fetch(url,{signal:controller.signal,cache:index?'reload':'default'})
     if(!response.ok)throw Error('HTTP '+response.status)
     const bytes=await response.arrayBuffer()
     if(!bytes.byteLength||(length&&bytes.byteLength!==length))throw Error('incomplete')
     return bytes
   }catch(error){
     if(index+1===attempts)throw Error(String(url).split('/').pop()+' · '+error.message)
     await sleep(350*2**index)
   }finally{clearTimeout(timeout)}
 }
}
async function prepare(manifest){
 const files=manifest.slice()
 let complete=0
 const total=files.reduce((sum,f)=>sum+f.size,0)
 async function worker(){
   while(files.length){
     const {path,size,entries}=files.shift()
     const block=await read(path,size)
     for(const [key,start,n,type] of entries){
       const blob=new Blob([new Uint8Array(block,start,n)],{type})
       urls.set(key,URL.createObjectURL(blob))
     }
     complete+=size
     if(loading)loading.textContent='正在加载球场… '+Math.floor(100*complete/total)+'%'
   }
 }
 await Promise.all([worker(),worker(),worker()])
}
if(packs)await prepare(JSON.parse(packs.textContent))
export function asset(url){
 if(!urls.size)return url
 const path=new URL(url,document.baseURI).pathname
 const key=path.slice(new URL('.',document.baseURI).pathname.length)
 return urls.get(key)||url
}
export const bytes=url=>read(asset(url))
export const json=async url=>JSON.parse(new TextDecoder().decode(await bytes(url)))
