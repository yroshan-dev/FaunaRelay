const path = require('node:path')
const assert = require('assert'),
  fs = require('fs')
let app = {},
  modal = { close() {}, showModal() {} }
const document = {
    body: {
      classList: {
        toggle() {},
        contains() {
          return false
        },
      },
    },
    querySelector: () => null,
    getElementById: (k) => (k === 'modal' ? modal : k === 'app' ? app : k === 'toast' ? {} : null),
  },
  history = { replaceState() {}, pushState() {} },
  window = { scrollTo() {} },
  location = {},
  setTimeout = () => {},
  setInterval = () => {},
  addEventListener = () => {},
  requestAnimationFrame = () => {},
  sessionStorage = { setItem() {} },
  localStorage = {},
  Crew = { art: (i) => '<avatar>' + i + '</avatar>' }
eval(
  ['records', 'intake', 'experience', 'cards', 'overview', 'planner', 'team', 'chat', 'table', 'app']
    .map((n) => fs.readFileSync(path.join(__dirname, '../../dist/client/' + n + '.js'), 'utf8'))
    .join('\n') +
    `
function checkReports(){
 const kept=structuredClone(s),time=clock,back=()=>{Object.assign(s,structuredClone(kept));planBy={}}
 // The search tools have a fixed place, so the message box never moves when they appear.
 nav(3);const shape=()=>app.innerHTML.replace(/<details class="fold chatTools".*?<.details>/s,'').match(/<div class=chatToolsSlot><.div><div id=feed/)
 assert(shape());s.messages.push({by:s.members[1],text:'Hi',time:'08:00'});render();assert(shape()&&app.innerHTML.includes('chatTools"'));back()
 // The chat keeps the same place on the page before and after someone joins.
 assert.match(app.innerHTML,/<div class=sharedSlot>.*?<.div><div class="columns chatColumns">/s);assert.equal(followName('Ear follow-up'),'Ear follow-up')
 // Reported medicine waits for a person. It is never called "not logged".
 clock=()=>'23:30';s.tasks.push(task(0,'Apoquel tablet','08:00',0));assert(lateGroups(activeTasks()).some(g=>g.label==='Apoquel tablet'))
 s.messages.push({by:s.members[1],text:'I think Cooper had it',time:'09:00'});s.med.push({id:s.messages.length-1,pet:0,author:1})
 assert(!lateGroups(activeTasks()).some(g=>g.label==='Apoquel tablet'));assert(careStatus(0).issues.some(x=>x.text==='Medicine not confirmed'));clock=time;back()
 // A passed vaccine or follow-up is an alert, and the brief names both.
 {const n=alerts();s.pets[1].health=[{category:'Vaccination',title:'Rabies',date:localDay(-300),follow:localDay(-7)},{category:'Condition',title:'Limp',date:localDay(-20),follow:localDay(-5)}]
  assert.equal(alerts(),n+1);assert.match(warnings(),/Date passed · Bella/);assert.match(dailyBrief().join(' '),/Bella’s Rabies vaccine and Bella’s Limp follow-up/)
  assert.equal(glanceRows(1).find(x=>/Limp/.test(x.title)).level,'check')
  s.pets[1].health[1].followed=localDay();assert.match(JSON.stringify(sheetData(1).history),/Marked as done/);back()}
 // One cleaning is one job, on the card or in the plan.
 {const r=s.routines.find(r=>r.pet===1&&r.kind==='cleaning'),day=localDay(-1),row={pet:1,label:r.label,day,time:'10:00',routine:r.uid||'',msg:-1,by:''}
  s.past=[{...row,done:false}];r.last=day;r.by=s.members[1];const c=weekCare(1).rows.find(x=>x.kind==='cleaning').cells[5];assert.deepEqual([c.state,c.done,c.total],['done',1,1]);back()}
 // Two missed doses on one day are two missed doses.
 s.past=[1,2].map(()=>({pet:1,label:'Ear drops',day:localDay(-1),time:'08:00',done:false,missed:true,msg:-1}));assert.match(careSummary(1).join(' '),/2 missed doses recorded/);back()
 // Planner never keeps a hidden filter, and "Mine" can be cleared.
 planBy={who:'1',pet:'2'};s.inactive[1]=true;s.pets[2].archived=true;planSummary();assert.deepEqual([planBy.who,planBy.pet],['','']);back();s.pets[2].archived=false
 planBy={who:'0'};assert.match(planSummary(),/1 on.*Clear filters/s);back()
 // Someone new with the name of a person who left does not get their work.
 {const t=s.tasks.find(t=>t.done),m=s.messages[t.source];s.memberIds=s.members.map((_,i)=>'m'+i);m.authorId='m'+s.members.indexOf(m.by);s.members.push(m.by);s.memberIds.push('new');s.roles.push('')
  assert(wrote(m,s.members.indexOf(m.by))&&!wrote(m,s.members.length-1));back();delete s.memberIds}
 // Leaving dates that have passed are not "this week".
 {const was=s.centre;s.centre=true;s.pets[0].arrived=localDay(-30);s.pets[0].until=localDay(-10);const left=()=>animals().match(/<b>([0-9]+)<.b><small>Leaving/)[1];assert.equal(left(),'0');s.pets[0].until=localDay(3);assert.equal(left(),'1');back();s.centre=was}
}
assert.match(app.innerHTML,/Log in.*Explore as guest/);assert.match(app.innerHTML,/Sign up/)
// The number in Settings is the released version.
const oldMedia=globalThis.matchMedia;globalThis.matchMedia=()=>({matches:false});settings();globalThis.matchMedia=oldMedia;assert(modal.innerHTML.includes('FaunaRelay v'+require('../../package.json').version))
go('modes');assert.match(app.innerHTML,/Explore demo.*Start from scratch/s)
enterMode('demo')
for(let key of ['family0','family1','family2','dogs','wild','shelter']){
 start(key)
 // The mixed family and the wildlife demo each open with one overdue cleaning job.
 assert.equal(lateCleaning().length,['family2','wild'].includes(key)?1:0,key)
 for(let i=0;i<5;i++)nav(i)
 // The PDF is filled from the same records as the page.
 for(const card of s.pets.map((_,i)=>sheetData(i))){
  assert(card.name&&card.facts.length&&card.guide.length===3&&card.care.length>=4,key)
  assert(!/undefined|NaN|object Object|Invalid/.test(JSON.stringify(card)),key+' '+card.name)
 }
 // Every new screen reads the same status, and nothing on it is broken.
 for(const [i,p] of s.pets.entries()){
  for(const part of ['overview','medical','routine','documents']){profile(i,part);assert(!/undefined|NaN|object Object|Invalid/.test(modal.innerHTML),key+' '+p.name+' '+part)}
  const c=careStatus(i);assert(c.done<=c.total&&!/healthy|missed/i.test(c.label),c.label)
 }
 for(const view of ['grid','list']){petView=view;nav(1);assert(!/undefined|NaN|Invalid/.test(app.innerHTML),key+view)}petView=''
 {const all=activeTasks().length,sum=(k,list)=>list.reduce((n,v)=>{planBy={[k]:v};const m=planSummary().match(/<b>([0-9]+)<.b><small>Tasks (?:shown|today)/);assert(m,key+k+v);return n+ +m[1]},0)
  // Each filter splits the same tasks: nothing is lost or counted twice.
  assert.deepEqual([sum('who',s.members.map((_,i)=>i)),sum('pet',s.pets.map((_,i)=>i)),sum('time',['am','pm','eve']),sum('state',['open','done'])],[all,all,all,all],key)
  for(const g of ['','pet','who','time']){planBy={group:g};assert.equal(planGroups(activeTasks()).reduce((n,x)=>n+x[2].length,0),all);assert(!/undefined|NaN/.test(planSummary()),g)}planBy={}}
 for(const k of ['name','new','old','leaving','']){petSort=k;assert.deepEqual([...sortPets(s.pets.map((_,i)=>i))].sort((a,b)=>a-b),s.pets.map((_,i)=>i))}
 for(let i=0;i<s.members.length;i++){personPage(i);assert(!/undefined|NaN|object Object/.test(modal.innerHTML),key+i)}
 for(const f of teamFilters()){teamShow=f[0];nav(4);assert(!/undefined|NaN/.test(app.innerHTML),f[0])}
 // Suggestions never name medicine, and each chat filter shows only its own messages.
 assert(!quickNotes(-1).some(medication));for(const f of chatFilters){tab=3;chatShow=f[0];assert(!/undefined|NaN/.test(chat()))}chatShow='';
 planView='summary';nav(2);assert.match(app.innerHTML,/Everyone.*Mine.*Tasks today/s);assert(!/undefined|NaN|Invalid/.test(app.innerHTML+JSON.stringify(planReport())),key)
 assert.equal(planReport().sections.flatMap(x=>x[1]).filter(r=>/logged|planned/.test(r.right||'')).length,currentPets().length+Object.keys(careKinds).filter(k=>activeTasks().some(t=>careKind(t)===k)).length)
 // The planner table has a row for every animal on each of the 7 days, with nothing broken.
 nav(2);planView='table'
 for(planDay=0;planDay<7;planDay++){
  render();const rows=app.innerHTML.match(/<tr role=row class/g).length
  assert.equal(rows,currentPets().length,key);assert(!/undefined|NaN|Invalid/.test(planTable()),key+' day '+planDay)
 }
 planDay=0;planView='list'
 if(key==='family2'){
  // Care that nobody logged by its time is "not logged". Before its time it is still to do.
  const time=clock;clock=()=>'07:30';assert.equal(careStatus(1).level,'');assert.equal(careStatus(4).level,'check')
  clock=()=>'23:00';assert.match(careStatus(1).label,/not logged$/);assert(needsAttention(1));clock=time
  // A passed follow-up needs attention until a person marks it as done. Another visit does not close it.
  {const p=s.pets[0],real=p.health;p.health=[{category:'Condition',title:'Limp',date:localDay(-5),follow:localDay(-1)}];assert.equal(followUps(p).length,1);assert.equal(careStatus(0).label,'Limp follow-up date passed');assert.match(home(),/Limp follow-up was due yesterday/)
   p.health.push({category:'Veterinary visit',title:'Check',date:localDay(),follow:''});assert.equal(followUps(p).length,1);p.health[0].followed=localDay();assert.equal(followUps(p).length,0);assert.notEqual(careStatus(0).level,'check');p.health=real}
  // A message shows what it saved, taken from the records.
  const fed=s.tasks.find(t=>t.done);assert.match(savedLine(s.messages[fed.source]),/Saved: Cooper · Breakfast/);assert.equal(savedLine({by:'x'}),'')
  const words=(i,ahead,f)=>f(s.pets[i],i,ahead).map(x=>x.kind+':'+x.text.replaceAll('\u00a0',' '))
  assert.deepEqual(words(0,0,mealSlots)[0],'done:✓ 7:15 AM')
  assert.deepEqual(words(0,1,mealSlots),[':7:15 AM',':6:00 PM'])
  assert.deepEqual([words(0,0,cleaningSlots),words(1,0,cleaningSlots),words(4,0,cleaningSlots)],[['due:Due today'],['due:Due today'],['late:4 days late']])
  // Weekly cleaning that is due today comes back in 7 days. A daily job is expected every day.
  assert.deepEqual([1,6].map(n=>words(0,n,cleaningSlots)[0]),['none:–','none:–']);assert.deepEqual([1,6].map(n=>words(1,n,cleaningSlots)[0]),['due:Expected','due:Expected'])
  // Cleaned 3 days ago, every 7 days: expected in 4 days and on no other day this week.
  assert.deepEqual([1,2,3,4,5,6].map(n=>words(2,n,cleaningSlots)[0]),['none:–','none:–','none:–','due:Expected','none:–','none:–'])
  // Marking it as done changes the table at once.
  const r=s.routines.find(r=>r.pet===4&&r.kind==='cleaning'),was=r.last;r.last=localDay();assert.deepEqual(words(4,0,cleaningSlots),['done:✓ Today']);r.last=was
  assert.deepEqual([words(2,0,vaccineSlots),words(3,0,vaccineSlots)],[['none:Not added'],['none:Not added']])
  // Every vaccine due on the chosen day is shown, however many come before it.
  {const p=s.pets[0],real=p.health;p.health=[['A',0],['B',1],['C',2],['D',2],['E',2]].map(([title,n])=>({category:'Vaccination',title,date:'',follow:localDay(n)}))
   assert.deepEqual(words(0,2,vaccineSlots),['due:C','due:D','due:E']);assert.equal(words(0,0,vaccineSlots)[0],'due:A today');assert.equal(words(0,0,vaccineSlots).length,2);assert(words(0,1,vaccineSlots).includes('due:B'));p.health=real}
  // Medicine that nobody confirmed is never shown as done.
  s.messages.push({by:s.members[1],text:'I gave Cooper his tablet.',time:'08:00'});s.med.push({id:s.messages.length-1,pet:0,author:1})
  assert.deepEqual(words(0,0,medicineSlots),['check:Not confirmed']);s.med.pop();s.messages.pop()
 }
 if(key==='family2')checkReports()
 // The handover has no empty headings, and never doubts Max once all 12 dogs are fed.
 {const kept=structuredClone(s);s.tasks=[];for(const p of s.pets)p.notes='';if(s.block!=null)s.block=2;brief()
  assert.match(modal.innerHTML,/Nothing left to do today.*Nothing logged yet today/s);assert(!/Care notes|Only Max/.test(modal.innerHTML),key);Object.assign(s,kept)}
 // Someone who started as "You" is shown by name, also on earlier messages.
 {const kept=structuredClone(s);s.memberIds=s.members.map((_,i)=>'m'+i);s.members[0]='Maya Rao'
  assert.match(bubble({by:'You',authorId:'m0',text:'Hi',time:'08:00'}),/mine.*Maya Rao/);assert.match(bubble({by:'Bo · Imported',authorId:null,text:'Hi',time:'08:00'}),/Bo · Imported/)
  Object.assign(s,kept);delete s.memberIds}
 brief()
 // Vaccine dates on the demo cards belong in the brief. Without any, the heading stays away.
 if(key!=='shelter')assert.equal(modal.innerHTML.includes('Health to know'),s.pets.some(p=>(p.health||[]).some(r=>r.follow)),key)
 else{
  const clinic='Willow Creek demo clinic'
  const five=new Date()
  five.setDate(five.getDate()+5)
  const due=five.toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
  const original=['Bella · Allergy · Penicillin allergy · '+clinic,'Max · Condition · Sensitive stomach · '+clinic,'Mochi · Follow-up '+due+' · Routine check · '+clinic]
  assert.deepEqual(healthToKnow(),original)
  assert(modal.innerHTML.includes(['Health to know',...original,'','Still open'].join(String.fromCharCode(10))))
  assert.equal(s.pets.flatMap(p=>p.health||[]).length,3)
  assert.equal(s.pets[20].health[0].category,'Veterinary visit')
  profile(12)
  assert(modal.innerHTML.indexOf('Penicillin allergy')>0)
  assert(modal.innerHTML.indexOf('Penicillin allergy')<modal.innerHTML.indexOf('Leave the carrier'))
  profile(0);assert(!modal.innerHTML.includes('<strong>Allergy</strong>'))
  s.pets[12].archived=true
  assert.deepEqual(healthToKnow(),original.slice(1))
  s.pets[0].health[0].follow=localDay(-1)
  assert.equal(healthToKnow().filter(x=>x.includes('Check whether completed')).length,1)
  s.pets[0].health[0].follow=localDay()
  assert(!healthToKnow().join('').includes('Check whether completed'))
  s.pets[20].health=[]
  resetAsk()
  const confirmReset=modal.innerHTML.match(/onclick="([^"]+)" *>Confirm reset/)
  assert(confirmReset);eval(confirmReset[1])
  assert.deepEqual(healthToKnow(),original)
 }
 for(let i=0;i<s.pets.length;i++)profile(i)
 chooseAnimal();assert.match(modal.innerHTML,/Fill in manually.*Upload a PDF.*Describe to Kiko/)
 if(key==='shelter'){
 assert.equal(s.tasks.length,32);clarify();resolveFeed(true);assert.equal(alerts(),1);undo();resolveFeed(false);assert.equal(alerts(),0)
 tryMed();assert.equal(s.med[0].pet,12);assert.equal(alerts(),1);assert(medHistory(12).includes('unconfirmed'))
 }else if(!s.centre){
 s.routines=[]
 plan(task(0,'BREAKFAST','09:00',1));assert.equal(alerts(),1);skipMeal(0);assert.equal(alerts(),0);undo();undo();assert(!s.repeats)
 }
}
sitter();brief()
assert(!modal.innerHTML.includes('Health to know'))
s.pets[0].health=[{category:'Allergy',title:'Hay & grass',clinic:'Test clinic'}]
brief()
assert(modal.innerHTML.includes('Cooper · Allergy · Hay &amp; grass · Test clinic'))
const rendered=modal.innerHTML.split('<div id=summary style="white-space:pre-wrap">')[1].split('</div>')[0]
const savedGet=document.getElementById
document.getElementById=k=>k==='summary'?{textContent:rendered}:savedGet(k)
let copied
const navigator={clipboard:{writeText:text=>{copied=text}}}
copyBrief()
assert.equal(copied,rendered)
document.getElementById=savedGet
db.list.my1=model('Wilson',false);db.list.local2=model('Jones',true)
enterMode('guest');assert(!app.innerHTML.includes('Miller'));assert(app.innerHTML.includes('Wilson'));start('my1');assert(!s.pets.length);assert(!intakeUI('manual').includes('Try Olive'))
enterMode('personal');assert(!app.innerHTML.includes('Wilson'));assert(app.innerHTML.includes('Jones'));enterMode('demo');assert(!app.innerHTML.includes('Wilson'));assert(!app.innerHTML.includes('Jones'))
assert.equal(Object.fromEntries(extract('Daisy is a horse')).type,7)
assert.equal(Object.fromEntries(extract('Olive is a 5-year-old female tortoise.')).age,'5 years')

// Each pass starts with a new demo state.
db=blank();histories.clear()

enterMode('demo');start('family2');s.routines=[];tryMed()
let callback; form=(title,body,fn)=>callback=fn
verified(0,true);let input={pet:'0',when:'00:00',by:'1',source:'James Miller',checked:'on'}
for(let bad of [{when:'24:00'},{source:'x'},{by:'0'}]){callback({...input,...bad});assert.equal(alerts(),1)}
callback(input);assert.equal(s.med[0].pet,1);assert.equal(alerts(),0)
undo();verified(0,false);callback(input);brief();assert.equal(alerts(),1);assert(!modal.innerHTML.includes('No outstanding alerts'))
reviewMed(0);callback({source:'Called shift lead'});assert.equal(alerts(),0)
assert(validateEntry({days:'-3'}));assert(validateEntry({age:'−5'}))
assert(Object.fromEntries(extract('Hay at 7 AM and 5 PM. No apples.')).notes.includes('No apples'))

db=blank();histories.clear()

enterMode('demo');start('family2');s.speaker=chatRole=1;toggleArchive(2);assert.equal(currentPets().length,5);start('shelter');assert.equal(chatRole,0);start('family2');assert.equal(chatRole,1);undo();assert.equal(currentPets().length,6);confirmRemoval(1);assert.equal(chatRole,0);assert.equal(activeMembers().length,2);undo();assert.equal(activeMembers().length,3);cancelConfirmed(1);assert(!filtered().some(t=>t.i===1));sitter();assert(members().includes('James Miller'));
db=blank();histories.clear()

enterMode('demo');start('family0');plan(task(0,'Breakfast','10:15',1))
assert.equal(s.messages.at(-1).by,'Kiko')
extraMeal(0);callback({reason:'Agreed extra portion'})
assert.equal(alerts(),0);assert.equal(conflict(s.tasks.at(-1)),undefined)
assert.equal(pretty('18:00'),'6:00 PM')
assert.equal(pretty('00:00'),'12:00 AM')

// A single source must serve both chat and the planner.
db=blank();histories.clear();enterMode('guest')
db.list.mytest=model('Stable',false);start('mytest')
s.pets=[animal(7,'Olive'),animal(0,'Max')]
s.tasks=[task(0,'Medication','09:00',0),task(1,'Medicine','09:00',0)]
let prompt
form=(title,body,fn)=>{prompt={title,body};callback=fn}
sendNote('I think Olive had her medicine');verified(0,true)
assert(prompt.body.includes('selected>9:00 AM · Medication'))
callback({by:'0',when:'00:00',source:'Stable log',checked:'on',scheduled:'0'})
assert(s.tasks[0].done&&!s.tasks[1].done)
assert.equal(s.tasks[0].source,s.med[0].confirmation)
assert.equal(doseSources(0).length,1)
assert(!tasks(0).includes('>Log<'))
undo();assert(!s.tasks[0].done);assert.equal(alerts(),1)
verified(0,false);callback({by:'0',when:'00:00',source:'Stable log',checked:'on'})
assert(!warnings().includes('I think'));assert(warnings().includes('Dose missed'))
undo();s.tasks.push(task(0,'Evening medication','20:00',0));verified(0,true)
assert(!prompt.body.includes('selected>9:00 AM · Medication'))
callback({by:'0',when:'00:00',source:'Stable log',checked:'on',scheduled:'0'})
logTask(2);assert.equal(prompt.title,'Possible repeat dose');assert(!s.tasks[2].done)
logTask(1);assert.equal(prompt.title,'Confirm record')
callback({by:'0',when:'00:00',source:'Kennel log'})
sendNote('Max had his pill');verified(1,true);assert.equal(prompt.title,'Possible repeat dose')
linkDose(1,1,null,s.tasks[1].source);callback({})
assert.equal(doseSources(1).length,1);assert.equal(alerts(),0)
console.log('Workspace, intake, medication matching, duplicate warnings and identity checks passed')`
)

// Inside a form, a button's own id hides a function of the same name, so the two must differ.
{
  const all = [
    'records',
    'intake',
    'experience',
    'cards',
    'overview',
    'planner',
    'team',
    'chat',
    'table',
    'app',
  ]
    .map((n) => fs.readFileSync(path.join(__dirname, '../../dist/client/' + n + '.js'), 'utf8'))
    .join('\n')
  const called = new Set([...all.matchAll(/onclick="(\w+)\(/g)].map((m) => m[1]))
  for (const [, id] of all.matchAll(/\b(?:id|name)="?(\w+)/g)) assert(!called.has(id), 'name clash: ' + id)
}
