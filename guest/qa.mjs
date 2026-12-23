import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new Map()
globalThis.localStorage={getItem:k=>db.get(k),setItem:(k,v)=>db.set(k,v)}
globalThis.fetch=async p=>new Response(fs.readFileSync('web'+p))
const {fetch:f}=await import('./guest-test.mjs')
const api=async(k,b)=>(await f('/api/'+k,{body:JSON.stringify(b)})).json()
const dir=await api('market',{action:'market'})
if(dir.rows.length){
const company=dir.rows.find(x=>x.stock==='005930')
const a=await api('connect',{kind:'accounts',year:2025,basis:'CFS',code:company.code})
assert(a.rows.some(x=>x[0]==='매출액'))
}
await api('models',{data:{name:'QA'}})
assert.equal((await api('models'))[0].data.name,'QA')
await api('workspace',{state:{tab:3},base:0})
assert.equal((await api('workspace'))[0].state.tab,3)
db.clear()
assert.equal((await api('workspace')).length,0)
console.log('Guest data and storage checks passed')
