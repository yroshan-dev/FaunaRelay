import fs from 'node:fs'
import vm from 'node:vm'
const read=p=>fs.readFileSync(p,'utf8')
const sources=['records','intake','experience','cards','table','app'].map(k=>read('dist/'+k+'.js')).join('\n')
// Compile only fictional starter data. No browser code runs in the worker.
const demo=vm.runInNewContext(`
const app={},modal={close(){},showModal(){}}
const document={body:{classList:{toggle(){},contains(){return false}}},getElementById:k=>k==='modal'?modal:k==='app'?app:null}
const history={replaceState(){},pushState(){}},window={scrollTo(){}},location={},addEventListener=()=>{},requestAnimationFrame=()=>{},localStorage={},Crew={art:()=>''}
`+sources+`
enterMode('demo')
for(const key of ['family0','family1','family2','dogs','wild','shelter'])start(key)
sitter()
db.list`,{structuredClone})
// Used only on Cloudflare, where the deploy key cannot create tables.
const setup=fs.readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort().flatMap(f=>read('drizzle/'+f).split('--> statement-breakpoint'))
 .map(q=>q.trim().replace(/^CREATE (TABLE|INDEX|UNIQUE INDEX) /,'CREATE $1 IF NOT EXISTS ')).filter(Boolean)
if(!setup.every(q=>/^CREATE (TABLE|INDEX|UNIQUE INDEX) IF NOT EXISTS /.test(q)))throw Error('Only new tables and indexes can be created automatically')
const worker=read('dist/records.js')+'\nconst setup='+JSON.stringify(setup)+'\nconst fixtures='+JSON.stringify(demo)+'\n'+read('kiko.mjs')+'\n'+read('shift.mjs')+'\n'+read('server.mjs')
for(const folder of ['client','server']){
 fs.rmSync('dist/'+folder,{recursive:true,force:true})
 fs.mkdirSync('dist/'+folder)
}
for(const f of fs.readdirSync('dist',{withFileTypes:true}))if(f.isFile())fs.copyFileSync('dist/'+f.name,'dist/client/'+f.name)
fs.writeFileSync('dist/server/index.js',worker)
