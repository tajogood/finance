import {keys} from "./evidence"
const native=globalThis.fetch.bind(globalThis)
const read=k=>JSON.parse(localStorage.getItem("lf-public-"+k)||'[]')
const save=(k,a)=>localStorage.setItem("lf-public-"+k,JSON.stringify(a))
const reply=(a,status=200)=>new Response(JSON.stringify(a),{status,headers:{"Content-Type":"application/json"}})
const cache=new Map()
function archive(file){
 if(!cache.has(file))cache.set(file,native('/'+file+'.json').then(r=>r.json()).catch(e=>{cache.delete(file);throw e}))
 return cache.get(file)
}
export async function fetch(path,options={}){
 if(!path.startsWith('/api/'))return native(path,options)
 const p=JSON.parse(options.body||'{}'), updated=Date.now()
 if(path==='/api/teams')return reply([])
 if(path==='/api/models'){
  const m=read('models')
  if(!options.body)return reply(m)
  const id=p.id||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
  if(p.id&&m.find(i=>i.id===id)?.version!==p.version)return reply({},409)
  const record={id,updated,version:p.id?p.version+1:1}
  save('models',[{...record,data:p.data},...m.filter(i=>i.id!==id)])
  return reply(record)
 }
 if(path==='/api/workspace'){
  const rows=read('work')
  if(!options.body)return reply(rows)
  if((rows[0]?.seq||0)!==p.base)return reply({},409)
  const row={seq:p.base+1,updated}
  save('work',[{...row,state:p.state},...rows].slice(0,30))
  return reply(row)
 }
 if(path==='/api/market'){
  const rows=await archive('companies')
  if(p.action==='directory')return new Response(rows.map(x=>[x.code,x.stock,x.name].join('|')).join('\n'))
  if(p.action==='market')return reply({rows,count:rows.length,listed:rows.length,total:rows.length,done:rows.length})
  let items=read('favorites')
  if(p.action==='add'||p.action==='remove'){
   items=items.filter(x=>x.code!==p.code)
   if(p.action==='add')items.unshift({code:p.code,name:p.name,seen:0,updated:0,news:[]})
   save('favorites',items)
  }
  return reply({items})
 }
 if(path==='/api/connect'&&p.kind==='accounts'&&/^(2023|2024|2025)$/.test(p.year)&&['CFS','OFS'].includes(p.basis)){
  const raw=(await archive(p.year+p.basis))[p.code]
  if(raw)return reply({rows:Object.entries(raw[2]).map(([i,v])=>[keys[i],...v.map(n=>n==null?'':String(n))]).filter(r=>r[0])})
 }
 return reply({error:'공개판은 2023~2025년 수록 자료만 지원합니다. 다른 연도와 종목은 파일로 불러오세요.'},404)
}
