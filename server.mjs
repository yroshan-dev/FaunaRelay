// build.mjs prepends the shared record codec and the built-in demo fixtures.
// A guest workspace is kept until nobody who made it has opened it for KEEP days.
const uuid=Records.uid,DAY=86400000,KEEP=7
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
 if(/^\s*(clean|wash|scrub|rinse|scoop)/i.test(label))return ''
 const v=label.toLowerCase()
 return /breakfast|morning (meal|feed)/.test(v)?'breakfast':/lunch|midday (meal|feed)/.test(v)?'lunch':/dinner|supper|evening (meal|feed)/.test(v)?'dinner':/\b(feed|fed|feeding|meal|food)\b/.test(v)?'meal':''
}
const lookup=(rows,id)=>rows.find(r=>r.id===id)
function makeWorkspace(slot,input,zone,now){
 const day=Records.local(zone,now).slice(0,10)
 let v
 if(Object.hasOwn(fixtures,slot)){
  v=structuredClone(fixtures[slot])
  // Demo dates are stored as "days ago", so they always fit today.
  for(const p of v.pets){
   if(v.centre)p.arrived=Records.offsetDay(day,-p.days)
   if(p.ahead!==undefined){p.until=Records.offsetDay(day,p.ahead);delete p.ahead}
   for(const r of p.health||[])if(r.ago!==undefined){r.date=Records.offsetDay(day,-r.ago);r.follow=r.next===undefined?'':Records.offsetDay(day,r.next);delete r.ago;delete r.next}
  }
  if(slot==='shelter')for(const p of v.pets)for(const r of p.health||[]){
   r.date=Records.offsetDay(day,{Allergy:-3,Condition:-2,'Veterinary visit':-1}[r.category])
   if(r.follow)r.follow=Records.offsetDay(day,5)
  }
 }else{
  fields(input,'name centre kind owner')
  text(input.name,150);text(input.owner,120)
  check(flag(input.centre)&&[0,1,2].includes(input.kind))
  v={name:input.name,centre:input.centre,kind:input.kind,demo:false,members:[input.owner],roles:['Owner'],responsibilities:[],inactive:{},pets:[],tasks:[],routines:[],messages:[],med:[]}
 }
 const data=Records.encode(v)
 data.info={name:v.name,centre:v.centre,demo:v.demo,sitter:!!v.sitter,kind:v.kind}
 data.day=day
 for(const r of data.routines)if(r.ago!==undefined){r.last=Records.offsetDay(day,-r.ago);delete r.ago}
 for(const group of Records.collections)for(const r of data[group])stamp(group,r,zone,day,now)
 for(const a of data.animals)if(a.unnamed)nameAnimal(data,a)
 labelAnimals(data)
 if(data.block!=null){
  data.blockId=uuid()
  for(const t of data.tasks)if(lookup(data.animals,t.animal).i===0&&meal(t.label)==='breakfast')t.blockA=true
 }
 for(const r of data.routines)syncRoutine(data,r,zone,now)
 return refreshAlerts(data,now)
}
function stamp(group,r,zone,day,now){
 r.createdAt??=now;r.updatedAt=now
 if(group==='routines')r.since??=day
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
 for(const c of d.concerns||[])if(c.open)add(c.id,'concern')
 for(const r of lateCleaning(d))add(r.id,'cleaning')
 for(const a of d.animals)if(Records.stayEnded(a,d.day))add(a.id,'stay')
 return d
}
// Saved workspaces from before care cards have no cards and only a day count.
function openBody(body){
 const d=JSON.parse(body)
 d.routines??=[]
 if(d.info.centre)for(const a of d.animals)a.arrived??=Records.offsetDay(a.createdAt.slice(0,10),-Math.min(a.days||0,36500))
 return d
}
const present=(d,id)=>{const a=lookup(d.animals,id);return !!a&&!a.archived}
const lateCleaning=d=>d.routines.filter(r=>r.kind==='cleaning'&&!r.stopped&&present(d,r.animal)&&Records.cleaning(r,d.day).level==='warning')
// Keeps today's plan in step with a card. Finished care is never touched.
function syncRoutine(d,r,zone,now){
 const wanted=!r.stopped&&present(d,r.animal)&&(r.kind!=='cleaning'||Records.cleaning(r,d.day).late>=0)
 const label=Records.taskLabel(r),time=r.time||'10:00',person=lookup(d.caregivers,r.owner),owner=person&&!person.inactive?person.id:d.caregivers[0].id
 const today=d.tasks.filter(t=>t.day===d.day&&!t.cancelled&&t.animal===r.animal)
 let t=today.find(t=>t.routine===r.id)
 if(!wanted){if(t&&!t.done&&(r.stopped||r.kind==='cleaning')){t.cancelled=true;t.updatedAt=now}return}
 if(!t){
  // The same care already planned by hand becomes the card's task for today.
  const kind=meal(label),free=today.filter(t=>!t.routine&&!t.exception)
  t=free.find(t=>t.label.toLowerCase()===label.toLowerCase())||kind&&(free.find(t=>meal(t.label)===kind)||free.find(t=>meal(t.label)==='meal'&&!t.done))
  if(t)t.routine=r.id
 }
 if(t?.done){noteCleaning(d,t,now);return}
 if(!t){t={id:uuid(),animal:r.animal,owner,label,time,done:false,cancelled:false,source:null,exception:'',routine:r.id};d.tasks.push(t)}
 else if(!t.blockA)Object.assign(t,{owner,label,time})
 // A time that a clock change skips still gets a task.
 try{stamp('tasks',t,zone,d.day,now)}catch{t.at=now;t.day=d.day}
}
function noteCleaning(d,t,now){
 const r=t.done&&t.routine&&lookup(d.routines,t.routine)
 if(r?.kind==='cleaning')Object.assign(r,{last:d.day,by:lookup(d.messages,t.source)?.by||'',updatedAt:now})
}
// Numbers are counted per description and never used twice.
function nameAnimal(d,r,old){
 r.base=Records.describe(r)
 const key=r.base.toLowerCase()
 d.numbers??={}
 if(old?.unnamed&&old.base?.toLowerCase()===key)r.number=old.number
 else r.number=d.numbers[key]=(Object.hasOwn(d.numbers,key)?d.numbers[key]:0)+1
 r.name=r.base+' '+r.number
}
function labelAnimals(d){
 const taken=new Set(d.animals.filter(a=>!a.unnamed).map(a=>a.name.trim().toLowerCase()))
 for(const a of d.animals)if(a.unnamed)a.name=d.numbers[a.base.toLowerCase()]>1||taken.has(a.base.toLowerCase())?a.base+' '+a.number:a.base
}
function roll(d,day){
 if(d.day!==day){
  d.block=null;d.triedMeal=false;d.triedMed=false;d.day=day
 }
 return d
}
function view(row,now){
 const day=Records.local(row.zone,now).slice(0,10)
 const data=refreshAlerts(roll(openBody(row.body),day),now)
 data.tasks=data.tasks.filter(x=>x.day===day)
 data.handovers=(data.handovers||[]).filter(x=>x.day===day)
 const who=actor(row,data)
 return {id:row.id,slot:row.slot,zone:row.zone,revision:row.revision,day,data,undo:mayUndo(data,who)&&row.undo||'',
  owner:who.owner,me:who.me,full:who.full,people:row.people||'',invited:!!row.invited,seen:ages(row,Date.parse(now))}
}
// Seconds since each person last had the workspace open, so clocks need not agree.
function ages(row,now){
 return Object.fromEntries((row.seen||'').split(',').filter(Boolean).map(x=>x.split(':')).map(([id,at])=>[id,Math.max(0,Math.round((now-at)/1000))]))
}
// The creator always holds the first caregiver. Everyone else holds the
// caregiver stored with their membership. The browser never chooses this.
function actor(row,data){
 const joined=(row.people||'').split(',').filter(Boolean)
 const owner=!row.claim,me=owner?data.caregivers[0].id:row.claim
 // People who join by invite start with limited access: they view, chat and log care.
 return {owner,me,full:owner||!!lookup(data.caregivers,me)?.full,joined,shared:joined.length>0,
  speaks:id=>id===me||owner&&(!joined.length||data.info.demo&&!joined.includes(id))}
}
// Undo is for your own change, and only while it is still the latest one.
function mayUndo(data,who){return data.editor===undefined?who.owner:data.editor===who.me}
// Care cards start every day again. A demo also repeats its other tasks.
function newDay(d,day,zone,now){
 const last=d.day
 roll(d,day)
 if(d.info.demo)for(const t of d.tasks.filter(t=>t.day===last&&!t.cancelled&&!t.exception&&!t.routine)){
  const owner=lookup(d.caregivers,t.owner)
  const next={id:uuid(),animal:t.animal,owner:owner.inactive?d.caregivers[0].id:owner.id,label:t.label,time:t.time,done:false,cancelled:false,source:null,exception:''}
  stamp('tasks',next,zone,day,now);d.tasks.push(next)
 }
 for(const r of d.routines)syncRoutine(d,r,zone,now)
 d.editor=null
 return refreshAlerts(d,now)
}
function setCaregiver(r,old,d){
 fields(r,'id name role duty inactive full kind')
 check(r.kind===undefined||!!d&&Records.accessKinds(!!d.info.centre).includes(r.kind))
 check(r.full===(Records.fullKind(r.kind)?true:undefined))
 text(r.name,120);text(r.role,120,true);text(r.duty,1500,true)
 check(flag(r.inactive)&&!old?.inactive&&!/^kiko$/i.test(r.name.trim())&&!r.name.includes(' · '))
}
function setAnimal(r,old,d){
 fields(r,'id name i type breed age reason days sex notes color tint sample archived arrived until left outcome stays tag skip unnamed base number')
 text(r.type,150)
 for(const key of ['breed','age','reason','notes','color'])text(r[key]??'',key==='notes'?4000:300,true)
 check(Number.isInteger(r.i)&&r.i>=0&&r.i<18&&['Unknown','Male','Female'].includes(r.sex))
 check(Number.isInteger(r.days)&&r.days>=0&&r.days<=1000000&&!/[-−]\s*\d/.test(r.age))
 check(r.sample===undefined||r.sample===''||typeof r.sample==='string'&&r.sample===old?.sample)
 check(r.tint===undefined||Number.isInteger(r.tint)&&r.tint>=0&&r.tint<=10)
 check(r.archived===undefined||flag(r.archived))
 check(/^(?:(?:meals|vaccines|cleaning)(?: (?!$)|$))*$/.test(r.skip??''))
 if(d.info.centre)checkStay(r,old,d)
 else check(!r.unnamed&&!r.arrived&&!r.until&&!r.left&&!r.outcome&&!r.stays?.length&&!r.tag)
 if(r.unnamed)nameAnimal(d,r,old)
 else{text(r.name,150);delete r.unnamed;delete r.base;delete r.number}
 if(r.archived&&!old?.archived){
  check(!d.reports.some(x=>(!x.animal||x.animal===r.id)&&(!x.outcome||x.outcome==='Not given'&&!x.followUp)))
  check(!d.repeats.some(x=>!x.closed&&x.animal===r.id))
  check(!(d.concerns||[]).some(x=>x.open&&x.animal===r.id))
  check(![0,1,3].includes(d.block)||!d.tasks.some(t=>t.animal===r.id&&t.blockA))
 }
}
function checkStay(r,old,d){
 check(r.unnamed===undefined||flag(r.unnamed))
 text(r.tag??'',60,true)
 r.arrived=r.arrived||old?.arrived||d.day
 check(date(r.arrived)&&r.arrived<=d.day)
 check(!r.until||date(r.until)&&r.until>=r.arrived)
 check(!r.left===!r.outcome)
 if(r.left){check(date(r.left)&&r.left>=r.arrived&&r.left<=d.day&&Records.outcomes.includes(r.outcome));r.archived=true}
 check(r.stays===undefined||Array.isArray(r.stays)&&r.stays.length<=20)
 for(const x of r.stays||[]){fields(x,'arrived left outcome');check(date(x.arrived)&&date(x.left)&&Records.outcomes.includes(x.outcome))}
}
function setRoutine(r,old,d){
 fields(r,'id animal owner kind label detail type time every last by stopped')
 check(['meal','medicine','walk','cleaning'].includes(r.kind)&&lookup(d.animals,r.animal)&&flag(r.stopped)&&!old?.stopped)
 check(old?old.kind===r.kind&&old.animal===r.animal:!lookup(d.animals,r.animal).archived&&d.routines.length<600)
 check(lookup(d.caregivers,r.owner)&&(!lookup(d.caregivers,r.owner).inactive||old?.owner===r.owner))
 text(r.label,100);text(r.detail,300,true);text(r.type,40,true);text(r.by,120,true)
 if(old)r.since=old.since
 if(r.kind==='cleaning'){
  check(Number.isInteger(r.every)&&r.every>=1&&r.every<=365&&(r.last===''||date(r.last)&&r.last<=d.day)&&(r.time===''||clock(r.time)))
  check(r.by===''||r.by===old?.by||d.caregivers.some(c=>c.name===r.by))
 }else check(clock(r.time)&&r.every===0&&r.last===''&&r.by==='')
 const other=d.routines.filter(x=>x.id!==r.id&&!x.stopped&&x.animal===r.animal&&x.kind===r.kind)
 if(r.kind==='meal')check(['Breakfast','Lunch','Dinner'].includes(r.label)&&(r.stopped||!other.some(x=>x.label===r.label)),409)
 if(r.kind==='walk')check(!Records.wild(lookup(d.animals,r.animal).i))
 if(['walk','cleaning'].includes(r.kind))check(!medication(r.label)&&!meal(r.label))
}
function addMedicalRecord(r,old,d,who){
 fields(r,'id animal category date title clinic details follow by')
 check(!old&&lookup(d.animals,r.animal)&&!lookup(d.animals,r.animal).archived)
 check(['Veterinary visit','Vaccination','Allergy','Condition','Procedure','Lab result','Other'].includes(r.category))
 text(r.title,250);text(r.clinic,250);text(r.by,120);text(r.details,1500,true)
 check(date(r.date)&&r.date<=d.day&&(r.follow===''||date(r.follow)&&r.follow>=r.date))
 const author=d.caregivers.find(x=>x.name===r.by&&!x.inactive)
 check(author);check(who.speaks(author.id),403);r.author=author.id
}
function addMessage(r,old,d,who){
 fields(r,'id author by text time importDay evidence distinction')
 text(r.evidence??'',500,true);text(r.distinction??'',500,true)
 check(!old);text(r.by,150);text(r.text,5500);text(r.time,32)
 check(r.importDay===''||date(r.importDay))
 check(r.time==='Time unknown'||/^(?:(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?|(?:0?[1-9]|1[0-2]):[0-5]\d(?::[0-5]\d)?\s*[ap]m)$/i.test(r.time))
 if(r.author!==null){
  check(lookup(d.caregivers,r.author)?.name===r.by&&!lookup(d.caregivers,r.author).inactive)
  check(who.speaks(r.author),403)
 }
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
 if(old?.routine)r.routine=old.routine
 if(r.done&&medication(r.label))check(!d.info.sitter)
}
function reviewMedication(r,old,d,who){
 fields(r,'id message author animal outcome confirmation followUp')
 const m=lookup(d.messages,r.message)
 check(m&&(medication(m.text)||m.medicine)&&m.author===r.author&&(!r.animal||lookup(d.animals,r.animal)))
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
  if(r.outcome!=='Linked to existing record'&&Records.reviewers(d.caregivers,who.joined,!!d.info.demo).some(c=>c.id!==r.author))check(answer.author!==r.author)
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
// Limited access. Everything else an invited person says goes through the chat,
// where Kiko logs finished care and drafts the rest for someone with full access.
function limitedChange(group,r,old,d,who){
 if(group==='messages')return check(!old&&(r.author===who.me||r.author===null&&r.by==='Kiko'),403)
 if(group==='tasks')return check(old&&r.done&&!medication(old.label)&&r.owner===old.owner&&(r.exception||'')===(old.exception||''),403)
 if(group==='reports')return check(!old,403)
 if(group==='repeats')return check(!old||r.closed,403)
 // "Mark as done" on a cleaning card that is not due today.
 check(group==='routines'&&old&&old.kind==='cleaning'&&!old.stopped,403)
 check(r.by===lookup(d.caregivers,who.me).name&&date(r.last)&&r.last<=d.day&&(!old.last||r.last>=old.last),403)
 for(const k of ['animal','owner','kind','label','detail','type','time','every','stopped'])check((r[k]||'')===(old[k]||''),403)
}
function applyChanges(before,changes,zone,now,who){
 const d=structuredClone(before)
 const handlers={caregivers:setCaregiver,animals:setAnimal,medical:addMedicalRecord,routines:setRoutine,messages:addMessage,tasks:completeTask,reports:reviewMedication,repeats:mealAlert}
 const seen=new Set(Records.collections.flatMap(k=>d[k].map(x=>x.id)))
 const changed=new Set()
 check(Array.isArray(changes)&&changes.length<=250)
 for(const item of changes){
  fields(item,'group value')
  const {group,value:r}=item
  check(typeof group==='string')
  if(group==='block'){
   check(who.owner,403)
   check((d.block===0&&r===1)||(d.block===1&&[2,3].includes(r)));d.block=r;continue
  }
  if(group==='triedMeal'||group==='triedMed'){check(who.full,403);check(r===true);d[group]=r;continue}
  check(typeof group==='string'&&Object.hasOwn(handlers,group)&&validId(r?.id)&&!changed.has(r.id))
  if(group==='caregivers')check(who.owner,403)
  if(d.info.sitter)check(['tasks','messages','reports','repeats'].includes(group))
  const rows=d[group],old=lookup(rows,r.id)
  check(old||!seen.has(r.id));changed.add(r.id)
  if(d.info.sitter&&group==='tasks')check(old&&r.done)
  if(!who.full)limitedChange(group,r,old,d,who)
  handlers[group](r,old,d,who)
  if(old)r.createdAt=old.createdAt
  stamp(group,r,zone,d.day,now)
  if(old)rows[rows.indexOf(old)]=r
  else rows.push(r)
 }
 labelAnimals(d)
 for(const t of d.tasks)if(changed.has(t.id))noteCleaning(d,t,now)
 for(const r of d.routines)if(changed.has(r.id)||changed.has(r.animal)&&lookup(before.animals,r.animal)?.archived&&present(d,r.animal))syncRoutine(d,r,zone,now)
 // Kiko speaks only through a repeat-meal review created in the same change.
 for(const m of d.messages)if(changed.has(m.id)&&m.by==='Kiko')check(d.repeats.some(r=>changed.has(r.id)&&r.message===m.id),403)
 for(const group of ['animals','caregivers']){
  const active=d[group].filter(x=>!x.inactive)
  check(active.length===new Set(active.map(x=>x.name.trim().toLowerCase())).size)
 }
 check(!d.caregivers[0].inactive)
 d.editor=who.me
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
// A reset demo keeps everyone who joined, under the caregiver they chose.
function keepSeats(before,next,row){
 const seats=[before.caregivers[0].id,...(row.people||'').split(',').filter(Boolean)]
 let body=JSON.stringify(next)
 const missing=[]
 for(const id of seats){
  const old=lookup(before.caregivers,id)
  if(!old)continue
  const same=id===seats[0]?next.caregivers[0]:next.caregivers.find(c=>c.name===old.name)
  if(same)body=body.replaceAll(same.id,id)
  else missing.push(old)
 }
 next=JSON.parse(body)
 next.caregivers.push(...missing)
 for(const id of seats){const was=lookup(before.caregivers,id),is=lookup(next.caregivers,id);if(was&&is)for(const k of ['kind','full'])if(was[k])is[k]=was[k]}
 return next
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
// Counts for a whole UTC day, for the shared free model allowance.
async function limitDay(db,key,now,max){
 const day=Math.floor(now/DAY)
 const row=await db.prepare('INSERT INTO request_limits(bucket,expires,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits').bind(await digest('day:'+key+':'+day),(day+1)*DAY).first()
 check(row.hits<=max,429)
}
async function purge(db,now){
 await db.batch([db.prepare('DELETE FROM visitors WHERE expires<=?').bind(now),db.prepare('DELETE FROM request_limits WHERE expires<=?').bind(now)])
}
// Undo steps are the largest part of the database. A workspace nobody has opened
// for a day keeps its records but not its old versions.
async function trim(db,now){
 const idle=now+(KEEP-1)*DAY-3600000
 await db.prepare(`DELETE FROM undo_history WHERE workspace IN (SELECT w.id FROM visitors o JOIN workspaces w ON w.visitor=o.id WHERE o.expires<=?1
  AND NOT EXISTS(SELECT 1 FROM members m JOIN visitors v ON v.id=m.visitor WHERE m.workspace=w.id AND v.expires>?1))`).bind(idle).run()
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
// Rows this visitor may open: created here, or joined by invite, while the
// creator's session is still live.
const extras=`(SELECT label FROM undo_history WHERE workspace=w.id ORDER BY revision DESC LIMIT 1) AS undo,
 (SELECT group_concat(caregiver) FROM (SELECT caregiver FROM members JOIN visitors v ON v.id=members.visitor AND v.expires>?1 WHERE workspace=w.id ORDER BY joined,caregiver)) AS people,
 (SELECT count(*) FROM invites WHERE workspace=w.id) AS invited,
 (SELECT group_concat(caregiver||':'||seen) FROM presence WHERE workspace=w.id) AS seen`
const query=`SELECT w.*,m.caregiver AS claim,${extras} FROM workspaces w
 JOIN visitors o ON o.id=w.visitor AND o.expires>?1
 LEFT JOIN members m ON m.workspace=w.id AND m.visitor=?2
 WHERE (w.visitor=?2 OR m.visitor IS NOT NULL)`
const invited=`SELECT w.*,'' AS claim,${extras} FROM invites i JOIN workspaces w ON w.id=i.workspace
 JOIN visitors o ON o.id=w.visitor AND o.expires>?1 WHERE i.token=?2`
// Live checks are frequent and must not write to the database, so they use a
// small per-instance counter instead of request_limits.
const checks=new Map()
function limitChecks(key,now){
 const minute=Math.floor(now/60000)
 if(checks.minute!==minute){checks.clear();checks.minute=minute}
 const n=(checks.get(key)||0)+1
 check(n<=80,429);checks.set(key,n)
}
async function api(request,db,now,env){
 const origin=new URL(request.url).origin
 check(request.method==='POST'&&request.headers.get('origin')===origin&&request.headers.get('x-fauna')==='1',403)
 const local=/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
 const cookie=local?'frDev':'__Host-frGuest'
 const raw=request.headers.get('cookie')?.split(/; */).find(x=>x.startsWith(cookie+'='))?.slice(cookie.length+1)
 const ip=request.headers.get('CF-Connecting-IP')||'local'
 const b=await payload(request)
 fields(b,'op id slot zone input revision day changes label token caregiver name people message question before text kind item note person preview')
 const live=b.op==='sync'
 if(!live&&await limit(db,'address:'+ip,now,240)===1)await purge(db,now)
 const headers={'Cache-Control':'no-store','Content-Type':'application/json'}
 const send=value=>new Response(JSON.stringify(value),{headers})
 const setCookie=(value,age)=>headers['Set-Cookie']=cookie+'='+value+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+age+(local?'':'; Secure')
 const iso=new Date(now).toISOString()
 let secret=raw&&/^[0-9a-f-]{72}$/.test(raw)?raw:''
 let visitor=await digest(secret)
 let guest=secret&&await db.prepare('SELECT expires FROM visitors WHERE id=? AND expires>?').bind(visitor,now).first()
 if(!guest&&b.op==='load'){
  await limit(db,'new:'+ip,now,30)
  secret=uuid()+uuid();visitor=await digest(secret);guest={expires:now+KEEP*DAY}
  await db.prepare('INSERT INTO visitors VALUES (?,?)').bind(visitor,guest.expires).run()
  setCookie(secret,KEEP*DAY/1000)
 }else if(guest&&b.op==='load'&&guest.expires<now+(KEEP-1)*DAY){
  // Opening the app starts the 7 days again. This writes at most once a day.
  guest.expires=now+KEEP*DAY
  await db.prepare('UPDATE visitors SET expires=? WHERE id=?').bind(guest.expires,visitor).run()
  setCookie(secret,KEEP*DAY/1000)
 }
 if(!guest&&!live)await purge(db,now)
 check(guest,401)
 if(live)limitChecks(visitor,now)
 else await limit(db,visitor,now,90)
 // Each workspace capability is derived from the private random cookie and
 // workspace UUID. Only the verifier is persisted. No token is returned in JSON.
 const access=id=>digest('workspace:'+id+':'+secret)
 const allowed=async r=>r&&(r.claim||r.access===await access(r.id))?r:null
 const find=async id=>allowed(await db.prepare(query+' AND w.id=?3').bind(now,visitor,id).first())
 // Saves the start of a new day once, so task IDs are the same for everyone.
 async function today(row){
  const day=Records.local(row.zone,now).slice(0,10),d=openBody(row.body)
  if(d.day>=day||!d.info.demo&&!d.routines.some(r=>!r.stopped))return row
  const body=JSON.stringify(newDay(d,day,row.zone,iso))
  const saved=await db.prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE id=? AND revision=?').bind(body,row.id,row.revision).run()
  if(saved.meta.changes===1)return {...row,revision:row.revision+1,body}
  return {...row,...await db.prepare('SELECT revision,body FROM workspaces WHERE id=?').bind(row.id).first()}
 }
 // Notes that this person has a shared workspace open, at most once a minute.
 async function touch(row){
  if(!row.people&&!row.claim)return
  const me=row.claim||JSON.parse(row.body).caregivers[0].id,rest=(row.seen||'').split(',').filter(x=>x&&!x.startsWith(me+':'))
  const last=(row.seen||'').split(',').find(x=>x.startsWith(me+':'))
  if(last&&now-last.split(':')[1]<60000)return
  // A status that cannot be saved must never stop the real request.
  try{await db.prepare('INSERT INTO presence(workspace,caregiver,seen) SELECT id,?,? FROM workspaces WHERE id=? ON CONFLICT(workspace,caregiver) DO UPDATE SET seen=excluded.seen').bind(me,now,row.id).run()}catch{return}
  row.seen=[...rest,me+':'+now].join(',')
 }
 if(b.op==='load'||b.op==='end'){
  fields(b,'op')
  if(b.op==='end'){
   await db.prepare('DELETE FROM visitors WHERE id=?').bind(visitor).run()
   setCookie('',0);return send({})
  }
  const rows=(await db.prepare(query).bind(now,visitor).all()).results
  const list=[]
  for(const r of rows)if(await allowed(r))list.push(view(await today(r),iso))
  return send({until:guest.expires,list,ai:!!(env.GEMINI_API_KEY||env.AI)})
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
 if(b.op==='peek'||b.op==='join'){
  fields(b,b.op==='peek'?'op token':'op token caregiver name')
  check(typeof b.token==='string'&&/^[0-9a-f]{32}$/.test(b.token),404)
  const token=await digest('invite:'+b.token)
  for(let attempt=0;attempt<6;attempt++){
   let target=await db.prepare(invited).bind(now,token).first()
   check(target,404)
   const mine=await find(target.id)
   if(mine)return send(b.op==='peek'?{id:mine.id}:view(await today(mine),iso))
   target=await today(target)
   const d=openBody(target.body),taken=[d.caregivers[0].id,...(target.people||'').split(',')]
   if(b.op==='peek')return send({name:d.info.name,centre:!!d.info.centre,demo:!!d.info.demo,host:d.caregivers[0].name,
    people:d.caregivers.filter(c=>!c.inactive).map(c=>({id:c.id,name:c.name,role:c.role,taken:taken.includes(c.id)}))})
   check(taken.length<=20,409)
   check((b.caregiver===undefined)!==(b.name===undefined))
   let c
   if(b.caregiver!==undefined){
    c=lookup(d.caregivers,b.caregiver)
    check(c&&!c.inactive&&!taken.includes(c.id),409)
    // Access given to someone who had this name before does not carry over.
    delete c.full;delete c.kind
   }else{
    text(b.name,60)
    c={id:uuid(),name:b.name.trim(),role:'',duty:'',inactive:false}
    setCaregiver(c)
    check(!d.caregivers.some(x=>!x.inactive&&x.name.trim().toLowerCase()===c.name.toLowerCase()),409)
    stamp('caregivers',c,target.zone,d.day,iso);d.caregivers.push(c)
   }
   const day=Records.local(target.zone,now).slice(0,10)
   const hello={id:uuid(),author:c.id,by:c.name,text:'Joined the chat.',time:Records.local(target.zone,now).slice(11,16),importDay:'',evidence:'',distinction:''}
   stamp('messages',hello,target.zone,day,iso);d.messages.push(hello)
   d.editor=null
   const body=JSON.stringify(d)
   check(encoder.encode(body).length<=750000,413)
   const saved=await db.batch([
    db.prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM invites WHERE token=? AND workspace=workspaces.id)').bind(body,target.id,target.revision,token),
    db.prepare('INSERT INTO members(workspace,visitor,caregiver,joined) SELECT id,?,?,? FROM workspaces WHERE id=? AND revision=? AND body=?').bind(visitor,c.id,now,target.id,target.revision+1,body)
   ])
   if(saved[0].meta.changes===1){const fresh=await find(target.id);await touch(fresh);return send(view(fresh,iso))}
  }
  check(false,409)
 }
 check(validId(b.id))
 let row=await find(b.id)
 check(row,404)
 row=await today(row)
 await touch(row)
 if(live){
  fields(b,'op id revision people')
  return send(b.revision===row.revision&&b.people===(row.people||'')?{same:true,seen:ages(row,now)}:view(row,iso))
 }
 if(b.op==='read'){fields(b,'op id');return send(view(row,iso))}
 // Saves one server-made change on the latest version, with undo.
 async function mutate(label,edit){
  for(let attempt=0;attempt<8;attempt++){
   let r=await find(b.id);check(r,404);r=await today(r)
   const d=openBody(r.body);roll(d,Records.local(r.zone,iso).slice(0,10))
   const who=actor(r,d)
   if(!edit(d,who,r))return null
   d.editor=who.me;refreshAlerts(d,iso)
   const body=JSON.stringify(d);check(encoder.encode(body).length<=750000,413)
   const saved=await db.batch([
    db.prepare('INSERT INTO undo_history(workspace,revision,label,body) SELECT id,revision,?,body FROM workspaces WHERE id=? AND revision=?').bind(label,r.id,r.revision),
    db.prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE id=? AND revision=?').bind(body,r.id,r.revision),
    db.prepare('DELETE FROM undo_history WHERE workspace=? AND revision NOT IN (SELECT revision FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 25)').bind(r.id,r.id)])
   if(saved[1].meta.changes===1)return view(await find(r.id),iso)
  }
  check(false,409)
 }
 if(['kiko','ask','intake'].includes(b.op)){
  const d=roll(openBody(row.body),Records.local(row.zone,iso).slice(0,10)),who=actor(row,d)
  let message
  if(b.op==='kiko'){
   fields(b,'op id message');check(validId(b.message))
   message=lookup(d.messages,b.message)
   check(message&&message.author&&who.speaks(message.author)&&message.day===d.day&&now-Date.parse(message.createdAt)<600000)
   if(message.kiko)return send({row:view(row,iso)})
  }else if(b.op==='ask'){fields(b,'op id question before');text(b.question,400)
   check(b.before===undefined||Array.isArray(b.before)&&b.before.length<=4)
   for(const x of b.before||[]){fields(x,'question answer unsent');text(x.question,400);text(x.answer,1000);check(x.unsent===undefined||flag(x.unsent))}}
  else{fields(b,'op id text');text(b.text,20000);check(!d.info.sitter&&who.full,403)}
  if(!env.GEMINI_API_KEY&&!env.AI)return send({busy:true})
  await limitDay(db,'ai:'+visitor,now,60);await limitDay(db,'ai-address:'+ip,now,200)
  if(b.op==='intake'){
   const found=await think(env,intakeRules,'<text>\n'+b.text+'\n</text>',intakeSchema)
   return send(found?{fields:cleanIntake(found,d.day)}:{busy:true})
  }
  d.limited=b.op==='ask'&&!who.full
  const {ids,about}=kikoContext(d,row.zone,now,b.message)
  if(b.op==='ask'){
   const earlier=(b.before||[]).map(x=>({question:x.question,answer:x.answer})),last=earlier.at(-1)?.question||''
   const asked=doseFollowUp(last,b.question)?last+' '+b.question:b.question
   const said=await think(env,askRules+appGuide(d,who),JSON.stringify({...about,...(earlier.length?{earlier}:{}),question:{from:lookup(d.caregivers,who.me)?.name,text:b.question}}),askSchema)
   const answer=said?safeAnswer(clip(said.answer,900),asked,JSON.stringify(about)):asksDose(asked)?safeAnswer('',asked,''):''
   const checked=asksDose(asked)?'':careCheck(d,said,b.question,ids,row.zone,now,who)
   // Answering "What is the name?" still belongs to the request before it.
   const words=/^What (?:is the name|kind of animal)\b/.test(earlier.at(-1)?.answer||'')?last+'\n'+b.question:b.question
   const act=asksDose(asked)||answer===askVet||checked&&asksWork(b.question)||checked&&b.question.split(/[.!?\n]+/).filter(x=>x.trim()).every(isAsk)?null:askRequest(d,said,b.question,words)
   if(act?.drafts?.length===1){
    const f=act.drafts[0]=await readAgain(env,act.drafts[0],words,d.day)
    if(f.unnamed)f.name=nameless(d,f)||f.name
   }
   for(const f of act?.drafts||[])delete f.read
   const status=checked||pendingList(d,said)
   // Something they told Kiko here but never sent is not in the records yet.
   const unsent=status?(b.before||[]).filter(x=>x.unsent&&bearsOn(x.question,b.question,said)&&!d.messages.some(m=>m.day===d.day&&m.text===x.question)).slice(-2):[]
   const full=[status,...unsent.map(x=>'You told me “'+x.question+'”, but it isn’t saved yet. Tap “Send to Chat” under that message.'),checked&&(asksWork(b.question)||said?.check==='person')?'':checked||act?/\bvet/i.test(answer)?answer:'':answer,act?.text].filter(Boolean).join('\n')
   return send(full?{answer:full,...(act?.chat?{chat:true}:{}),...(act?.post?{post:act.post}:{}),...(act?.drafts?.length?{drafts:act.drafts}:{})}:{busy:true})
  }
  let plan=await think(env,chatRules+appGuide(d,who),JSON.stringify({...about,newest_message:{from:message.by,text:clip(message.text,2000)}}),chatSchema)
  if(!plan&&!asksDose(message.text))return send({busy:true})
  if(plan?.backup)plan=onlyNewest(d,plan,ids,message.text)
  const fresh=listOf(plan?.new_animals)
  if(fresh.length===1&&!d.info.sitter)plan.readNew=await readAgain(env,draftFields(fresh[0],'',d.day,message.text),message.text,d.day)
  const records=JSON.stringify({...about,recent_messages:undefined})
  // Someone may have saved while the model was thinking. Check against the latest.
  const saved=await mutate('Kiko’s update',(latest,me,r)=>{
   const m=lookup(latest.messages,b.message)
   return m&&!m.kiko&&m.day===latest.day&&applyKiko(latest,plan||{},ids,m,me,r.zone,iso,records)
  })
  return send(saved?{row:saved}:{quiet:true})
 }
 // Handing over. The preview and the saved message come from the same records.
 if(b.op==='finish'){
  fields(b,'op id person preview');check(validId(b.person)&&(b.preview===undefined||b.preview===true))
  const may=(d,who)=>{const c=lookup(d.caregivers,b.person);check(c&&!c.inactive);check(who.speaks(b.person),403)}
  if(b.preview){
   const d=roll(openBody(row.body),Records.local(row.zone,iso).slice(0,10)),who=actor(row,d)
   may(d,who);return send(handoverNote(d,who,b.person,row.zone,iso))
  }
  const saved=await mutate('handover',(d,who,r)=>{may(d,who);return addHandover(d,who,b.person,r.zone,iso)})
  return send({row:saved||view(await find(b.id),iso),nothing:!saved})
 }
 if(b.op==='settle'){
  fields(b,'op id kind item note');check(validId(b.item)&&['concern','proposal'].includes(b.kind))
  if(b.kind==='concern')text(b.note,300)
  const saved=await mutate(b.kind==='concern'?'health concern':'Kiko’s suggestion',(d,me,r)=>{
   check(me.full,403)
   const x=lookup(d[b.kind+'s']||[],b.item)
   if(!x?.open)return false
   x.open=false
   if(b.kind==='concern'){
    const by=lookup(d.caregivers,me.me)
    const m={id:uuid(),author:by.id,by:by.name,text:(lookup(d.animals,x.animal)?.name||'')+' · '+x.what+' · Checked: '+b.note.trim(),time:Records.local(r.zone,now).slice(11,16),importDay:'',evidence:'',distinction:''}
    stamp('messages',m,r.zone,d.day,iso);d.messages.push(m)
    x.closedBy=m.id
   }
   return true
  })
  return send({row:saved||view(await find(b.id),iso)})
 }
 if(b.op==='leave'){
  fields(b,'op id');check(row.claim,403)
  await db.batch([db.prepare('DELETE FROM members WHERE workspace=? AND visitor=?').bind(row.id,visitor),db.prepare('DELETE FROM presence WHERE workspace=? AND caregiver=?').bind(row.id,row.claim)])
  return send({deleted:true})
 }
 const makeToken=async nonce=>(await digest('invite:'+row.id+':'+nonce+':'+secret)).slice(0,32)
 if(['invite','uninvite','remove'].includes(b.op)){
  fields(b,b.op==='remove'?'op id caregiver':'op id')
  check(!row.claim&&!JSON.parse(row.body).info.sitter,403)
  if(b.op==='invite'){
   const nonce=uuid(),token=await makeToken(nonce)
   await db.prepare('INSERT INTO invites(token,workspace,nonce,created) VALUES(?,?,?,?) ON CONFLICT(workspace) DO NOTHING').bind(await digest('invite:'+token),row.id,nonce,now).run()
   const live=await db.prepare('SELECT nonce FROM invites WHERE workspace=?').bind(row.id).first()
   check(live,409)
   return send({token:await makeToken(live.nonce),row:view(await find(row.id),iso)})
  }
  const work=[db.prepare('DELETE FROM invites WHERE workspace=?').bind(row.id)]
  if(b.op==='remove'){
   check(validId(b.caregiver))
   work.push(db.prepare('DELETE FROM members WHERE workspace=? AND caregiver=?').bind(row.id,b.caregiver))
   work.push(db.prepare('DELETE FROM presence WHERE workspace=? AND caregiver=?').bind(row.id,b.caregiver))
  }
  await db.batch(work)
  return send({row:view(await find(row.id),iso)})
 }
 check(b.revision===row.revision&&b.day===Records.local(row.zone,iso).slice(0,10),409)
 const guard='id=? AND visitor=? AND revision=? AND access=?'
 const params=[row.id,row.visitor,row.revision,row.access]
 const before=roll(openBody(row.body),b.day)
 const who=actor(row,before)
 const operations=[],after=[]
 let next,label=row.undo
 if(b.op==='reset'){
  fields(b,'op id day revision')
  check(who.owner,403)
  if(!before.info.demo){
   const result=await db.prepare('DELETE FROM workspaces WHERE '+guard).bind(...params).run()
   check(result.meta.changes===1,409);return send({deleted:true})
  }
  next=keepSeats(before,makeWorkspace(row.slot,undefined,row.zone,iso),row);label=''
  operations.push(db.prepare('DELETE FROM undo_history WHERE workspace IN (SELECT id FROM workspaces WHERE '+guard+')').bind(...params))
 }else if(b.op==='undo'){
  fields(b,'op id day revision')
  check(mayUndo(before,who),409)
  const history=(await db.prepare('SELECT * FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 2').bind(row.id).all()).results
  check(history.length,409)
  next=refreshAlerts(roll(openBody(history[0].body),b.day),iso);label=history[1]?.label||''
  operations.push(db.prepare('DELETE FROM undo_history WHERE revision=? AND workspace IN (SELECT id FROM workspaces WHERE '+guard+')').bind(history[0].revision,...params))
 }else{
  check(b.op==='change');fields(b,'op id day revision changes label');text(b.label,500)
  next=applyChanges(before,b.changes,row.zone,iso,who)
  label=b.label
  operations.push(db.prepare('INSERT INTO undo_history SELECT id,revision,?,body FROM workspaces WHERE '+guard).bind(label,...params))
  // Removing a caregiver also ends that person's access.
  for(const c of next.caregivers)if(c.inactive&&!lookup(before.caregivers,c.id)?.inactive)
   for(const t of ['members','presence'])after.push(db.prepare('DELETE FROM '+t+' WHERE workspace=? AND caregiver=? AND EXISTS(SELECT 1 FROM workspaces WHERE id=? AND revision=?)').bind(row.id,c.id,row.id,row.revision+1))
 }
 const body=JSON.stringify(next)
 check(encoder.encode(body).length<=750000,413)
 // The guard on every statement binds the checks above to exactly the
 // version written. D1 commits the whole batch or rolls it back.
 operations.push(db.prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE '+guard).bind(body,...params))
 operations.push(db.prepare('DELETE FROM undo_history WHERE workspace=? AND revision NOT IN (SELECT revision FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 25)').bind(row.id,row.id))
 const results=await db.batch([...operations,...after])
 check(results[1].meta.changes===1,409)
 return send(view(after.length?await find(row.id):{...row,revision:row.revision+1,body,undo:label},iso))
}
// Reports whether the database answers. It never returns guest data.
async function health(url,env){
 const out={ok:false,scheme:url.protocol,setup:env.SELF_SETUP==='1',ai:!!env.GEMINI_API_KEY,backup:!!env.AI,tables:0}
 try{
  const count=async()=>(await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('visitors','workspaces','undo_history','request_limits','members','invites','presence')").first()).n
  out.tables=await count()
  if(out.setup&&out.tables<7){await env.DB.batch(setup.map(q=>env.DB.prepare(q)));out.tables=await count()}
  await env.DB.prepare(query).bind(Date.now(),'health').all()
  out.ok=out.tables===7
 }catch(e){out.error=String(e?.message||e).slice(0,200)}
 return new Response(JSON.stringify(out),{status:out.ok?200:503,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}})
}
export default {
 async fetch(request,env){
  const url=new URL(request.url)
  if(url.pathname==='/api/health'&&request.method==='GET')return health(url,env)
  if(url.pathname!=='/api')return env.ASSETS?env.ASSETS.fetch(request):new Response(null,{status:404})
  const again=env.SELF_SETUP==='1'?request.clone():null
  try{
   try{return await api(request,env.DB,Date.now(),env)}
   catch(e){
    // A new database has no tables yet. Create them, then answer the request.
    if(!again||!/no such table/i.test(e?.message||''))throw e
    await env.DB.batch(setup.map(q=>env.DB.prepare(q)))
    return await api(again,env.DB,Date.now(),env)
   }
  }
  catch(e){if(!(e instanceof Response))console.error('request failed',e?.message);return new Response(null,{status:e instanceof Response?e.status:400,headers:{'Cache-Control':'no-store'}})}
 },
 async scheduled(event,env){const now=Date.now();await purge(env.DB,now);await trim(env.DB,now)}
}
