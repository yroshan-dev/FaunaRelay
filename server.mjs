// build.mjs prepends the shared record codec and the built-in demo fixtures.
const uuid=Records.uid,DAY=86400000
const validId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x)
const check=(ok,status=400)=>{if(!ok)throw new Response(null,{status})}
function fields(o,keys){
 check(o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.split(' ').includes(k)))
}
function text(x,max,optional=false){
 check(typeof x==='string'&&x.length<=max&&(optional||x.trim().length)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x))
}
const date=x=>typeof x==='string'&&/^\d{4}-\d\d-\d\d$/.test(x)&&!isNaN(Date.parse(x))&&Records.offsetDay(x,0)===x
const flag=x=>typeof x==='boolean'
const clock=x=>typeof x==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x)
const medication=x=>/\b(?:meds?|medications?|medicines?|pills?|tablets?|doses?|vaccines?|injections?|insulin|capsules?|prescriptions?|inhaler|eye drops?|ear drops?|administered)\b/i.test(x)
function meal(label){
 if(medication(label))return ''
 const v=label.toLowerCase()
 return /breakfast|morning (meal|feed)/.test(v)?'breakfast':/lunch|midday (meal|feed)/.test(v)?'lunch':/dinner|supper|evening (meal|feed)/.test(v)?'dinner':/\b(feed|fed|feeding|meal|food)\b/.test(v)?'meal':''
}
const lookup=(rows,id)=>rows.find(r=>r.id===id)
function makeWorkspace(slot,input,zone,now){
 const day=Records.local(zone,now).slice(0,10)
 let v
 if(Object.hasOwn(fixtures,slot)){
  v=structuredClone(fixtures[slot])
  if(slot==='shelter')for(const p of v.pets)for(const r of p.health||[]){
   r.date=Records.offsetDay(day,{Allergy:-3,Condition:-2,'Veterinary visit':-1}[r.category])
   if(r.follow)r.follow=Records.offsetDay(day,5)
  }
 }else{
  fields(input,'name centre kind owner')
  text(input.name,150);text(input.owner,120)
  check(flag(input.centre)&&[0,1,2].includes(input.kind))
  v={name:input.name,centre:input.centre,kind:input.kind,demo:false,members:[input.owner],roles:['Owner'],responsibilities:[],inactive:{},pets:[],tasks:[],messages:[],med:[]}
 }
 const data=Records.encode(v)
 data.info={name:v.name,centre:v.centre,demo:v.demo,sitter:!!v.sitter,kind:v.kind}
 data.day=day
 for(const group of Records.collections)for(const r of data[group])stamp(group,r,zone,day,now)
 if(data.block!=null){
  data.blockId=uuid()
  for(const t of data.tasks)if(lookup(data.animals,t.animal).i===0&&meal(t.label)==='breakfast')t.blockA=true
 }
 return refreshAlerts(data,now)
}
function stamp(group,r,zone,day,now){
 r.createdAt??=now;r.updatedAt=now
 if(group==='tasks'||group==='messages'){
  r.day=r.importDay||day
  r.at=r.time==='Time unknown'?now:Records.utc(zone,r.day,r.time)
 }
 if(group==='medical'){
  r.at=Records.utc(zone,r.date,'12:00')
  if(r.follow)r.followAt=Records.utc(zone,r.follow,'12:00')
 }
}
function refreshAlerts(d,now){
 const prior=d.alerts||[]
 d.alerts=[]
 function add(source,type){
  d.alerts.push(prior.find(a=>a.source===source&&a.type===type)||{id:uuid(),source,type,createdAt:now})
 }
 if([0,1,3].includes(d.block))add(d.blockId,'block')
 for(const r of d.reports)if(!r.outcome||r.outcome==='Not given'&&!r.followUp)add(r.id,r.outcome?'missed':'unconfirmed')
 for(const r of d.repeats)if(!r.closed)add(r.id,'repeat')
 return d
}
function roll(d,day){
 if(d.day!==day){
  d.block=null;d.triedMeal=false;d.triedMed=false;d.day=day
 }
 return d
}
function view(row,now){
 const day=Records.local(row.zone,now).slice(0,10)
 const data=refreshAlerts(roll(JSON.parse(row.body),day),now)
 data.tasks=data.tasks.filter(x=>x.day===day)
 return {id:row.id,slot:row.slot,zone:row.zone,revision:row.revision,day,data,undo:row.undo||''}
}
function setCaregiver(r,old){
 fields(r,'id name role duty inactive')
 text(r.name,120);text(r.role,120,true);text(r.duty,1500,true)
 check(flag(r.inactive)&&!old?.inactive&&!/^kiko$/i.test(r.name.trim())&&!r.name.includes(' · '))
}
function setAnimal(r,old,d){
 fields(r,'id name i type breed age reason days sex notes color tint sample archived')
 text(r.name,150);text(r.type,150)
 for(const key of ['breed','age','reason','notes','color'])text(r[key]??'',key==='notes'?4000:300,true)
 check(Number.isInteger(r.i)&&r.i>=0&&r.i<18&&['Unknown','Male','Female'].includes(r.sex))
 check(Number.isInteger(r.days)&&r.days>=0&&r.days<=1000000&&!/[-−]\s*\d/.test(r.age))
 check(r.sample===undefined||r.sample===''||typeof r.sample==='string'&&r.sample===old?.sample)
 check(r.tint===undefined||Number.isInteger(r.tint)&&r.tint>=0&&r.tint<=10)
 check(r.archived===undefined||flag(r.archived))
 if(r.archived&&!old?.archived){
  check(!d.reports.some(x=>(!x.animal||x.animal===r.id)&&(!x.outcome||x.outcome==='Not given'&&!x.followUp)))
  check(!d.repeats.some(x=>!x.closed&&x.animal===r.id))
  check(![0,1,3].includes(d.block)||!d.tasks.some(t=>t.animal===r.id&&t.blockA))
 }
}
function addMedicalRecord(r,old,d){
 fields(r,'id animal category date title clinic details follow by')
 check(!old&&lookup(d.animals,r.animal)&&!lookup(d.animals,r.animal).archived)
 check(['Veterinary visit','Vaccination','Allergy','Condition','Procedure','Lab result','Other'].includes(r.category))
 text(r.title,250);text(r.clinic,250);text(r.by,120);text(r.details,1500,true)
 check(date(r.date)&&r.date<=d.day&&(r.follow===''||date(r.follow)&&r.follow>=r.date))
 const author=d.caregivers.find(x=>x.name===r.by&&!x.inactive)
 check(author);r.author=author.id
}
function addMessage(r,old,d){
 fields(r,'id author by text time importDay evidence distinction')
 text(r.evidence??'',500,true);text(r.distinction??'',500,true)
 check(!old);text(r.by,150);text(r.text,5500);text(r.time,32)
 check(r.importDay===''||date(r.importDay))
 check(r.time==='Time unknown'||/^(?:(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?|(?:0?[1-9]|1[0-2]):[0-5]\d(?::[0-5]\d)?\s*[ap]m)$/i.test(r.time))
 if(r.author!==null)check(lookup(d.caregivers,r.author)?.name===r.by&&!lookup(d.caregivers,r.author).inactive)
 else check(r.by==='Kiko'||r.by==='Imported'||r.by.endsWith(' · Imported'))
}
function taskFields(r,d){
 fields(r,'id animal owner label time done source cancelled exception')
 check(validId(r.id)&&lookup(d.animals,r.animal)&&lookup(d.caregivers,r.owner)&&!lookup(d.caregivers,r.owner).inactive)
 text(r.label,200);text(r.exception,500,true)
 check(clock(r.time)&&flag(r.done)&&flag(r.cancelled)&&!(r.cancelled&&r.done))
 check(r.done?!!lookup(d.messages,r.source):r.source===null)
}
function completeTask(r,old,d){
 taskFields(r,d)
 check(!old?.done&&!old?.cancelled&&(!old||old.day===d.day))
 if(r.done){
  check(old&&r.label===old.label&&r.animal===old.animal&&r.time===old.time&&!lookup(d.animals,r.animal).archived)
  check(!d.tasks.some(t=>t.done&&t.source===r.source))
 }
 if(r.exception&&r.exception!==old?.exception)check(!r.done&&r.exception.trim()&&d.repeats.some(x=>!x.closed&&x.animal===r.animal&&x.proposed.label===r.label))
 if(old?.blockA)r.blockA=true
 if(r.done&&medication(r.label))check(!d.info.sitter)
}
function reviewMedication(r,old,d){
 fields(r,'id message author animal outcome confirmation followUp')
 const m=lookup(d.messages,r.message)
 check(m&&medication(m.text)&&m.author===r.author&&(!r.animal||lookup(d.animals,r.animal)))
 check(r.animal===null||validId(r.animal))
 check(!d.reports.some(x=>x.message===r.message&&x.id!==r.id))
 if(!old){
  check(!r.outcome&&!r.confirmation&&!r.followUp)
  const words=v=>' '+v.toLowerCase().replace(/[^\p{L}\d]+/gu,' ').trim()+' '
  const matches=d.animals.filter(a=>words(m.text).includes(words(a.name)))
  check(r.animal===(matches.length===1?matches[0].id:null))
 }
 else{
  check(!d.info.sitter&&old.message===r.message&&old.author===r.author&&(!old.animal||old.animal===r.animal))
  if(old.outcome)check(old.outcome==='Not given'&&!old.followUp&&r.followUp&&r.outcome===old.outcome&&r.confirmation===old.confirmation)
 }
 check(['','Given','Not given','Linked to existing record'].includes(r.outcome))
 if(!r.outcome)check(r.confirmation===null&&r.followUp===null)
 else{
  const answer=lookup(d.messages,r.confirmation)
  check(r.animal&&answer&&answer.author&&r.confirmation!==r.message)
  if(r.outcome!=='Linked to existing record'&&d.caregivers.filter(x=>!x.inactive).length>1)check(answer.author!==r.author)
  if(r.followUp!==null)check(r.outcome==='Not given'&&lookup(d.messages,r.followUp))
 }
}
function mealAlert(r,old,d){
 fields(r,'id message animal source existing editingTask proposed label time closed')
 taskFields(r.proposed,d);text(r.label,200)
 check(lookup(d.messages,r.message)?.by==='Kiko'&&r.proposed.animal===r.animal&&meal(r.label)&&clock(r.time)&&flag(r.closed))
 if(!old)check(!r.closed&&d.tasks.some(t=>t.day===d.day&&t.animal===r.animal&&!t.cancelled&&t.label===r.label&&t.time===r.time))
 check(!old?.closed&&(!old||r.message===old.message&&r.animal===old.animal))
 for(const key of ['existing','editingTask'])check(r[key]===null||lookup(d.tasks,r[key]))
 check(r.source===null||lookup(d.messages,r.source))
}
function doses(d,animal){
 return new Set([...d.tasks.filter(t=>t.animal===animal&&t.done&&medication(t.label)).map(t=>t.source),
  ...d.reports.filter(r=>r.animal===animal&&r.outcome==='Given').map(r=>r.confirmation)])
}
function verifyCompletion(d,before,row,source,zone,now){
 const m=lookup(d.messages,source),animal=row.animal
 const previous=doses(before,animal)
 if(previous.has(source)){
  check(!row.outcome||row.outcome==='Linked to existing record');return
 }
 check(!lookup(before.messages,source)&&m.author&&m.day===d.day&&m.time!=='Time unknown')
 if(!row.blockA)check(m.at<=now)
 if(!row.outcome&&medication(row.label)){
  check(!d.reports.some(r=>(!r.animal||r.animal===animal)&&(!r.outcome||r.outcome==='Not given'&&!r.followUp)),409)
 }
 if(row.outcome==='Not given'){check(m.evidence?.trim().length>=4);return}
 if(row.outcome||medication(row.label)){
  check(!d.info.sitter&&row.outcome!=='Linked to existing record')
  check(m.evidence?.trim().length>=4&&new Set(m.evidence.trim().toLowerCase()).size>=3)
  const others=[...doses(d,animal)].filter(id=>id!==source&&lookup(d.messages,id).day===d.day)
  if(others.length){
   check(m.distinction?.trim().length>0&&others.every(id=>previous.has(id)),409)
   check(others.every(id=>lookup(d.messages,id).at!==m.at),409)
  }
 }
}
function applyChanges(before,changes,zone,now){
 const d=structuredClone(before)
 const handlers={caregivers:setCaregiver,animals:setAnimal,medical:addMedicalRecord,messages:addMessage,tasks:completeTask,reports:reviewMedication,repeats:mealAlert}
 const seen=new Set(Records.collections.flatMap(k=>d[k].map(x=>x.id)))
 const changed=new Set()
 check(Array.isArray(changes)&&changes.length<=250)
 for(const item of changes){
  fields(item,'group value')
  const {group,value:r}=item
  check(typeof group==='string')
  if(group==='block'){
   check((d.block===0&&r===1)||(d.block===1&&[2,3].includes(r)));d.block=r;continue
  }
  if(group==='triedMeal'||group==='triedMed'){check(r===true);d[group]=r;continue}
  check(typeof group==='string'&&Object.hasOwn(handlers,group)&&validId(r?.id)&&!changed.has(r.id))
  if(d.info.sitter)check(['tasks','messages','reports','repeats'].includes(group))
  const rows=d[group],old=lookup(rows,r.id)
  check(old||!seen.has(r.id));changed.add(r.id)
  if(d.info.sitter&&group==='tasks')check(old&&r.done)
  handlers[group](r,old,d)
  if(old)r.createdAt=old.createdAt
  stamp(group,r,zone,d.day,now)
  if(old)rows[rows.indexOf(old)]=r
  else rows.push(r)
 }
 for(const group of ['animals','caregivers']){
  const active=d[group].filter(x=>!x.inactive)
  check(active.length===new Set(active.map(x=>x.name.trim().toLowerCase())).size)
 }
 check(!d.caregivers[0].inactive)
 for(const r of d.reports)if(changed.has(r.id)&&r.outcome&&!lookup(before.reports,r.id)?.outcome){
  verifyCompletion(d,before,r,r.confirmation,zone,now)
  const linked=d.tasks.find(t=>t.source===r.confirmation)
  if(linked)check(linked.animal===r.animal&&medication(linked.label)&&r.outcome!=='Not given')
 }
 for(const t of d.tasks)if(changed.has(t.id)&&!t.cancelled){
  if(t.done&&t.exception)check(!before.tasks.some(x=>x.done&&x.animal===t.animal&&x.day===d.day&&meal(x.label)===meal(t.label)&&lookup(d.messages,x.source).at===lookup(d.messages,t.source).at),409)
  if(t.done)verifyCompletion(d,before,t,t.source,zone,now)
  const kind=meal(t.label)
  if(kind&&!t.exception){
   check(!d.tasks.some(x=>x.day===d.day&&x.id!==t.id&&!x.cancelled&&x.animal===t.animal&&!x.exception&&
    meal(x.label)&&(kind===meal(x.label)||kind==='meal'||meal(x.label)==='meal')),409)
  }
  if(t.exception&&t.exception!==lookup(before.tasks,t.id)?.exception){
   const review=d.repeats.find(x=>changed.has(x.id)&&x.closed&&x.animal===t.animal&&x.proposed.label===t.label)
   check(review&&!lookup(before.repeats,review.id)?.closed&&lookup(before.repeats,review.id))
   check((review.editingTask||review.existing||review.proposed.id)===t.id)
  }
 }
 return refreshAlerts(d,now)
}
const encoder=new TextEncoder()
async function digest(value){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value))),n=>n.toString(16).padStart(2,'0')).join('')
}
async function limit(db,key,now,max){
 const minute=Math.floor(now/60000)
 const row=await db.prepare('INSERT INTO request_limits(bucket,expires,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits').bind(await digest(key+':'+minute),(minute+1)*60000).first()
 check(row.hits<=max,429)
 return row.hits
}
async function purge(db,now){
 await db.batch([db.prepare('DELETE FROM visitors WHERE expires<=?').bind(now),db.prepare('DELETE FROM request_limits WHERE expires<=?').bind(now)])
}
async function payload(request){
 check(request.headers.get('content-type')?.split(';')[0]==='application/json'&&request.body)
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true})
 let size=0,s=''
 for(;;){
  const chunk=await reader.read();if(chunk.done)break
  size+=chunk.value.length;check(size<=65536,413)
  s+=decoder.decode(chunk.value,{stream:true})
 }
 try{return JSON.parse(s+decoder.decode())}catch{check(false)}
}
const query='SELECT w.*,(SELECT label FROM undo_history WHERE workspace=w.id ORDER BY revision DESC LIMIT 1) AS undo FROM workspaces w WHERE visitor=?'
async function api(request,db,now){
 const origin=new URL(request.url).origin
 check(request.method==='POST'&&request.headers.get('origin')===origin&&request.headers.get('x-fauna')==='1',403)
 const local=/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
 const cookie=local?'frDev':'__Host-frGuest'
 const raw=request.headers.get('cookie')?.split(/; */).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)
 const ip=request.headers.get('CF-Connecting-IP')||'local'
 if(await limit(db,'address:'+ip,now,240)===1)await purge(db,now)
 const b=await payload(request)
 fields(b,'op id slot zone input revision day changes label')
 const headers={'Cache-Control':'no-store','Content-Type':'application/json'}
 const send=value=>new Response(JSON.stringify(value),{headers})
 const setCookie=(value,age)=>headers['Set-Cookie']=cookie+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(local?'':'; Secure')
 const iso=new Date(now).toISOString()
 let secret=raw&&/^[0-9a-f-]{72}$/.test(raw)?raw:''
 let visitor=await digest(secret)
 let guest=secret&&await db.prepare('SELECT expires FROM visitors WHERE id=? AND expires>?').bind(visitor,now).first()
 if(!guest&&b.op==='load'){
  await limit(db,'new:'+ip,now,30)
  secret=uuid()+uuid();visitor=await digest(secret);guest={expires:now+DAY}
  await db.prepare('INSERT INTO visitors VALUES (?,?)').bind(visitor,guest.expires).run()
  setCookie(secret,86400)
 }
 if(!guest)await purge(db,now)
 check(guest,401)
 await limit(db,visitor,now,90)
 // Each workspace capability is derived from the private random cookie and
 // workspace UUID. Only the verifier is persisted. No token is returned in JSON.
 const access=id=>digest('workspace:'+id+':'+secret)
 if(b.op==='load'||b.op==='end'){
  fields(b,'op')
  if(b.op==='end'){
   await db.prepare('DELETE FROM visitors WHERE id=?').bind(visitor).run()
   setCookie('',0);return send({})
  }
  const rows=(await db.prepare(query).bind(visitor).all()).results
  const list=[]
  for(const r of rows)if(r.access===await access(r.id))list.push(view(r,iso))
  return send({until:guest.expires,list})
 }
 if(b.op==='create'){
  fields(b,'op slot zone input')
  text(b.zone,70);text(b.slot,55)
  check(Object.hasOwn(fixtures,b.slot)||/^(my|local)[0-9a-f-]{10,40}$/.test(b.slot))
  if(Object.hasOwn(fixtures,b.slot))check(b.input===undefined)
  try{Records.local(b.zone,now)}catch{check(false)}
  const id=uuid(),data=makeWorkspace(b.slot,b.input,b.zone,iso)
  const insert=await db.prepare('INSERT OR IGNORE INTO workspaces(id,visitor,slot,access,zone,created,revision,body) SELECT ?,?,?,?,?,?,1,? WHERE (SELECT count(*) FROM workspaces WHERE visitor=?)<24')
   .bind(id,visitor,b.slot,await access(id),b.zone,iso,JSON.stringify(data),visitor).run()
  check(insert.meta.changes,409)
  return send(view({id,slot:b.slot,zone:b.zone,revision:1,body:JSON.stringify(data)},iso))
 }
 check(validId(b.id))
 const row=await db.prepare(query+' AND w.id=? AND w.access=?').bind(visitor,b.id,await access(b.id)).first()
 check(row,404)
 if(b.op==='read'){fields(b,'op id');return send(view(row,iso))}
 check(b.revision===row.revision&&b.day===Records.local(row.zone,iso).slice(0,10),409)
 const guard='id=? AND visitor=? AND revision=? AND access=?'
 const params=[row.id,visitor,row.revision,row.access]
 const before=roll(JSON.parse(row.body),b.day)
 const operations=[]
 let next,label=row.undo
 if(b.op==='reset'){
  fields(b,'op id day revision')
  if(!before.info.demo){
   const result=await db.prepare('DELETE FROM workspaces WHERE '+guard).bind(...params).run()
   check(result.meta.changes===1,409);return send({deleted:true})
  }
  next=makeWorkspace(row.slot,null,row.zone,iso);label=''
  operations.push(db.prepare('DELETE FROM undo_history WHERE workspace IN (SELECT id FROM workspaces WHERE '+guard+')').bind(...params))
 }else if(b.op==='undo'){
  fields(b,'op id day revision')
  const history=(await db.prepare('SELECT * FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 2').bind(row.id).all()).results
  check(history.length,409)
  next=refreshAlerts(roll(JSON.parse(history[0].body),b.day),iso);label=history[1]?.label||''
  operations.push(db.prepare('DELETE FROM undo_history WHERE revision=? AND workspace IN (SELECT id FROM workspaces WHERE '+guard+')').bind(history[0].revision,...params))
 }else{
  check(b.op==='change');fields(b,'op id day revision changes label');text(b.label,500)
  next=applyChanges(before,b.changes,row.zone,iso)
  label=b.label
  operations.push(db.prepare('INSERT INTO undo_history SELECT id,revision,?,body FROM workspaces WHERE '+guard).bind(label,...params))
 }
 const body=JSON.stringify(next)
 check(encoder.encode(body).length<=750000,413)
 // The guard on every statement binds the checks above to exactly the
 // version written. D1 commits the whole batch or rolls it back.
 operations.push(db.prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE '+guard).bind(body,...params))
 operations.push(db.prepare('DELETE FROM undo_history WHERE workspace=? AND revision NOT IN (SELECT revision FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 25)').bind(row.id,row.id))
 const results=await db.batch(operations)
 check(results[1].meta.changes===1,409)
 return send(view({...row,revision:row.revision+1,body,undo:label},iso))
}
export default {
 async fetch(request,env){
  if(new URL(request.url).pathname!=='/api')return env.ASSETS?env.ASSETS.fetch(request):new Response(null,{status:404})
  try{return await api(request,env.DB,Date.now())}
  catch(e){return new Response(null,{status:e instanceof Response?e.status:400,headers:{'Cache-Control':'no-store'}})}
 },
 async scheduled(event,env){await purge(env.DB,Date.now())}
}
