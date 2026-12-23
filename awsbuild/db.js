import {DatabaseSync} from 'node:sqlite'
import fs from 'node:fs'
const db=new DatabaseSync('larix.sqlite')
db.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;')
db.exec(fs.readFileSync('app/schema.sql','utf8'))
function prepare(sql,args=[]){
 const q=db.prepare(sql)
 return {
 bind:(...p)=>prepare(sql,p),
 async all(){return {results:q.all(...args)}},
 async first(){return q.get(...args)??null},
 async run(){return {success:true,meta:q.run(...args)}},
 async raw(){q.setReturnArrays(true);return q.all(...args)},
 execute(){return {results:q.all(...args)}}
 }
}
export const env={DART_API_KEY:process.env.DART_API_KEY,DB:{prepare,async batch(stmts){
 db.exec("BEGIN IMMEDIATE")
 try{const rows=stmts.map(s=>s.execute());db.exec("COMMIT");return rows}
 catch(e){db.exec("ROLLBACK");throw e}
}}}
