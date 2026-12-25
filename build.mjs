import fs from 'node:fs'
import vm from 'node:vm'
const read=p=>fs.readFileSync(p,'utf8')
const sources=['intake','experience','app'].map(k=>read('dist/'+k+'.js')).join('\n')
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
const worker=read('dist/records.js')+'\nconst fixtures='+JSON.stringify(demo)+'\n'+read('server.mjs')
for(const folder of ['client','server']){
 fs.rmSync('dist/'+folder,{recursive:true,force:true})
 fs.mkdirSync('dist/'+folder)
}
for(const f of fs.readdirSync('dist',{withFileTypes:true}))if(f.isFile())fs.copyFileSync('dist/'+f.name,'dist/client/'+f.name)
fs.writeFileSync('dist/server/index.js',worker)
