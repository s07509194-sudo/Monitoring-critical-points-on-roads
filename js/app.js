// تحميل البيانات من مجلد data (يحتاج تشغيل المشروع عبر Live Server)
const [meta,pts,mun,roadsGj,PR,CON,rainTrapsGj,wadiNetworkGj]=await Promise.all(
  ['data/meta.json','data/points.json','data/municipality.geojson','data/roads.geojson','data/proposals.json','data/contractors.json','data/rain-traps/rain-traps.geojson','data/wadi-network/wadi-network.geojson'].map(u=>fetch(u).then(r=>r.json())));
const D={sectors:meta.sectors,cats:meta.cats,pts,mun,roads:roadsGj,rainTraps:rainTrapsGj,wadiNetwork:wadiNetworkGj};
const SEV=[{n:'عالية الخطورة',c:'#ff2d55'},{n:'متوسطة الخطورة',c:'#ffc400'},{n:'منخفضة الخطورة',c:'#2ee59d'}];
const SEC=D.sectors, P=D.pts;
// ترتيب العرض من اليمين إلى اليسار: شمال، جنوب، شرق، غرب، مع بقاء فهارس البيانات كما هي
const CARD_ORDER=[0,2,3,1];
const selSec=new Set(SEC.map((_,i)=>i)), selSev=new Set([0,1,2]);
const selCat=new Set(D.cats.map((_,i)=>i));
let insightFilter=null;
let roadMode=false;
// مواقع تمركز المعدات المقترحة أثناء الحالة المطرية (data/proposals.json)
const PROP={n:'مواقع تجمع المعدات',c:'#a855f7'};let showProp=true;
const selMat=[0,1,2].map(()=>new Set(SEC.map((_,i)=>i)));   // لكل مستوى خطورة: القطاعات المحددة
const selEq=new Set(SEC.map((_,i)=>i));                      // القطاعات المحددة لمواقع تجمع المعدات
const openDD=new Set();                                       // القوائم المنسدلة المفتوحة
// حساب المسافة التقريبية بالمتر بين نقطة ومقطع طريق، مع إسقاط الإحداثيات على سطح محلي
const roadSegments=D.roads.features.flatMap(f=>{
  const c=f.geometry.coordinates;
  return c.slice(1).map((q,i)=>[c[i],q]);
});
function pointToSegmentMeters(p,a,b){
  const lat=(p.y+a[1]+b[1])/3, kx=111320*Math.cos(lat*Math.PI/180), ky=110540;
  const px=p.x*kx, py=p.y*ky, ax=a[0]*kx, ay=a[1]*ky, bx=b[0]*kx, by=b[1]*ky;
  const dx=bx-ax,dy=by-ay,t=Math.max(0,Math.min(1,((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1)));
  return Math.hypot(px-(ax+t*dx),py-(ay+t*dy));
}
const nearAxialRoad=p=>roadSegments.some(([a,b])=>pointToSegmentMeters(p,a,b)<=70);
const baseVis=p=>selSec.has(p.s)&&selSev.has(p.v)&&selMat[p.v].has(p.s)&&selCat.has(p.c);
const vis=p=>baseVis(p)&&(!roadMode||nearAxialRoad(p));
// المساندة وقت الذروة: أقرب موقع تجمع في قطاع آخر (مسافة بالكيلومتر)
const hav=(a,b)=>{const q=Math.PI/180,dy=(b.y-a.y)*q,dx=(b.x-a.x)*q,h=Math.sin(dy/2)**2+Math.cos(a.y*q)*Math.cos(b.y*q)*Math.sin(dx/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const near=(ref,list)=>list.reduce((b,q)=>{const d=hav(ref,q);return !b||d<b.d?{q,d}:b},null);
PR.forEach(p=>p.sup=near(p,PR.filter(q=>q.s!=p.s)));
const SUP=SEC.map((_,s)=>{const m=PR.filter(p=>p.s==s),a=m.length?m:P.filter(p=>p.s==s);
  const ref={x:a.reduce((t,p)=>t+p.x,0)/a.length,y:a.reduce((t,p)=>t+p.y,0)/a.length};return near(ref,PR.filter(q=>q.s!=s))});
const conName=n=>(CON[n]||{}).contractor||'';
const $=id=>document.getElementById(id);
const cnt=(arr,f,n)=>{const a=Array(n).fill(0);arr.forEach(p=>a[f(p)]++);return a};
const maxBase=Math.max(...SEC.map((_,s)=>Math.max(...[0,1,2].map(v=>P.filter(p=>p.s==s&&p.v==v).length))));
// أطوال الطرق المعتمدة حسب جدول توزيع الطرق، بترتيب SEC: شمال، غرب، جنوب، شرق
const roadKmBySec=[108.52,136.39,82.39,121.43];
const roadKmTotal=448.72;

/* ---------- map ---------- */
const map=L.map('map',{preferCanvas:true,zoomControl:true});
// لتغيير الخلفية: استبدل رابط الصور الفضائية أدناه برابط خريطة أخرى
const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Esri World Imagery'}).addTo(map);
const lbl=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,opacity:.85}).addTo(map);
const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'});
const secLayers=D.mun.features.map(f=>{
  const i=SEC.findIndex(s=>s.n==f.properties.n);
  const l=L.geoJSON(f,{style:()=>({color:SEC[i].c,weight:3,fillColor:SEC[i].c,fillOpacity:.16,dashArray:'8 5'})}).addTo(map);
  l.bindTooltip(SEC[i].n,{permanent:true,direction:'center',className:'sectag'});
  l.idx=i;return l;});
// وميض الحدود الإدارية للقطاع عند تحديد أي عنصر خاص به
const secBase=l=>({color:SEC[l.idx].c,weight:3,dashArray:'8 5',opacity:selSec.has(l.idx)?1:.15,fillOpacity:selSec.has(l.idx)?.16:0});
const flashT={};
function flash(i){
  const l=secLayers.find(x=>x.idx==i);if(!l)return;
  clearTimeout(flashT[i]);
  let n=0;
  const step=()=>{
    if(n>=6||!selSec.has(i)){l.setStyle(secBase(l));return}
    l.setStyle(n%2==0?{color:'#fff',weight:8,dashArray:null,opacity:1,fillColor:SEC[i].c,fillOpacity:.5}:secBase(l));
    n++;flashT[i]=setTimeout(step,230);
  };
  flashT[i]=setTimeout(step,350); // بعد انتهاء حركة الزوم على القطاع
}
const roads=L.geoJSON(D.roads,{style:{color:'#fff',weight:2,opacity:.75},onEachFeature:(f,l)=>l.bindTooltip(f.properties.n||'')}).addTo(map);
const ptLayer=L.layerGroup().addTo(map);
const propLayer=L.layerGroup().addTo(map);
const cv=L.canvas({padding:.5});
const rainTraps=L.geoJSON(D.rainTraps,{pointToLayer:(f,latlng)=>L.circleMarker(latlng,{renderer:cv,radius:5,color:'#fff',weight:1.2,fillColor:'#ffd166',fillOpacity:.95}),onEachFeature:(f,l)=>l.bindPopup(`<b>مصيدة تصريف مياه الأمطار</b><br>${f.properties.name||'موقع مصيدة'}`)}).addTo(map);
// عند تفعيل الطرق المحورية تُفصل المصائد وتُقفل من قائمة الطبقات، وعند إلغاء التفعيل ترجع لحالتها السابقة
let rtRestore=false,prevRoadMode=false;
function syncRainTraps(){
  if(roadMode&&!prevRoadMode){rtRestore=map.hasLayer(rainTraps);if(rtRestore)map.removeLayer(rainTraps);}
  else if(!roadMode&&prevRoadMode){if(rtRestore)map.addLayer(rainTraps);rtRestore=false;}
  prevRoadMode=roadMode;
}
map.createPane('wadiPane');map.getPane('wadiPane').style.zIndex=350;
const wadiNetwork=L.geoJSON(D.wadiNetwork,{pane:'wadiPane',renderer:L.canvas({pane:'wadiPane',padding:.5}),style:{color:'#4cc9f0',weight:1,opacity:.9,fillColor:'#2a9df4',fillOpacity:.38},onEachFeature:(f,l)=>l.bindTooltip(`مجرى وادي${f.properties.area?` – مساحة ${f.properties.area.toLocaleString('en-US')} م²`:''}`,{sticky:true})}).addTo(map);
L.control.layers({'صور فضائية (Esri)':sat,'خريطة شوارع':osm},{'الطرق المحورية':roads,'شبكة الأودية':wadiNetwork,'مصائد تصريف مياه الأمطار':rainTraps,'أسماء المواقع':lbl},{collapsed:true,position:'topright'}).addTo(map);
map.setView([24.47,39.6],11);


/* ---------- glass colours ---------- */
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
const lite=(h,t)=>`rgb(${rgb(h).map(v=>Math.round(v+(255-v)*t))})`;
const dark=(h,t)=>`rgb(${rgb(h).map(v=>Math.round(v*(1-t)))})`;
// تدرج زجاجي: فاتح لامع من أول الشكل ثم اللون الأساسي ثم أغمق في الآخر
const gl=(cols,dir)=>ctx=>{
  const c=(Array.isArray(cols)?(cols[ctx.dataIndex]||cols[0]):cols), a=ctx.chart.chartArea;
  if(!a)return c;
  const g=dir=='h'?ctx.chart.ctx.createLinearGradient(a.left,0,a.right,0):dir=='d'?ctx.chart.ctx.createLinearGradient(a.left,a.top,a.right,a.bottom):ctx.chart.ctx.createLinearGradient(0,a.top,0,a.bottom);
  g.addColorStop(0,lite(c,.55));g.addColorStop(.4,c);g.addColorStop(1,dark(c,.3));return g;};
const edge={borderColor:'rgba(255,255,255,.85)',borderWidth:2};
Chart.register({id:'glow',beforeDatasetDraw(c){c.ctx.save();c.ctx.shadowColor='rgba(15,0,35,.55)';c.ctx.shadowBlur=14;c.ctx.shadowOffsetY=5},afterDatasetDraw(c){c.ctx.restore()}});
// وسيلة الإيضاح بألوان صافية (بدل التدرج)
const lgd=(cols,byDataset)=>({position:'bottom',rtl:true,textDirection:'rtl',labels:{color:'#15534d',boxWidth:14,boxHeight:14,font:{size:14,weight:'800'},generateLabels:ch=>(byDataset?ch.data.datasets:ch.data.labels).map((x,i)=>({text:byDataset?x.label:x,fontColor:'#15534d',fillStyle:cols[i],strokeStyle:'#15534d',lineWidth:1.5,hidden:byDataset?!ch.isDatasetVisible(i):!ch.getDataVisibility(i),index:i,datasetIndex:i}))}});
const CATC=['#ff6ad5','#22d3ee','#ffc400','#5b8cff','#ff8a3d','#2ee59d'];
const SECC=SEC.map(s=>s.c), SEVC=SEV.map(s=>s.c);

/* ---------- charts ---------- */
Chart.defaults.color='#15534d';Chart.defaults.font.family="Tajawal,Tahoma,sans-serif";Chart.defaults.font.size=14;Chart.defaults.font.weight='700';
Chart.defaults.borderColor='rgba(255,255,255,.18)';Chart.defaults.maintainAspectRatio=false;Chart.defaults.animation.duration=900;
Chart.register(ChartDataLabels);
Chart.defaults.set('plugins.datalabels',{color:'#fff',font:{weight:'800',size:15},textStrokeColor:'rgba(0,35,40,.9)',textStrokeWidth:3,display:c=>c.dataset.data[c.dataIndex]>0});
const tip={rtl:true,textDirection:'rtl',titleFont:{size:15,weight:'800'},bodyFont:{size:15,weight:'700'},footerFont:{size:14,weight:'700'},padding:12,displayColors:true};
const mk=(id,cfg)=>new Chart($(id),cfg);
const ch={
 c1:mk('c1',{type:'doughnut',data:{labels:SEV.map(s=>s.n),datasets:[{data:[],backgroundColor:gl(SEVC,'d'),...edge}]},options:{cutout:'70%',plugins:{legend:lgd(SEVC),tooltip:tip}}}),
 c2:mk('c2',{type:'bar',data:{labels:[],datasets:SEV.map(s=>({label:s.n,data:[],backgroundColor:gl(s.c,'h'),...edge,borderRadius:6}))},options:{indexAxis:'y',scales:{x:{reverse:true,stacked:true,ticks:{precision:0}},y:{stacked:true,position:'right'}},plugins:{legend:{display:false},tooltip:tip}}}),
 c3:mk('c3',{type:'doughnut',data:{labels:SEC.map(s=>s.n),datasets:[{data:[],backgroundColor:gl(SECC,'d'),...edge}]},options:{cutout:'70%',plugins:{legend:lgd(SECC),tooltip:tip}}}),
 c4:mk('c4',{type:'bar',data:{labels:D.cats,datasets:[{data:[],backgroundColor:gl(CATC,'h'),...edge,borderRadius:8}]},options:{indexAxis:'y',layout:{padding:{left:30}},scales:{x:{reverse:true,ticks:{precision:0}},y:{position:'right'}},plugins:{legend:{display:false},tooltip:tip,datalabels:{anchor:'end',align:'end'}}}}),
 c5:mk('c5',{type:'bar',data:{labels:SEC.map(s=>s.n),datasets:SEV.map(s=>({label:s.n,data:[],backgroundColor:gl(s.c,'v'),...edge,borderRadius:6}))},options:{scales:{x:{stacked:true},y:{stacked:true,ticks:{precision:0},position:'right'}},plugins:{legend:lgd(SEVC,true),tooltip:tip}}}),
 c6:mk('c6',{type:'bar',data:{labels:SEC.map(s=>s.n),datasets:[{data:[],backgroundColor:gl(SECC,'h'),...edge,borderRadius:8}]},options:{indexAxis:'y',layout:{padding:{left:40}},scales:{x:{reverse:true,max:100,ticks:{callback:v=>v+'%'}},y:{position:'right'}},plugins:{legend:{display:false},tooltip:{...tip,callbacks:{label:c=>c.parsed.x.toFixed(1)+'%'}},datalabels:{anchor:'end',align:'end',display:true,formatter:v=>v.toFixed(1)+'%'}}}})
	};
Object.values(ch).forEach(c=>{if(c.options.scales)Object.values(c.options.scales).forEach(s=>{s.grid={...(s.grid||{}),display:true,color:'rgba(21,83,77,.24)',lineWidth:1};s.border={...(s.border||{}),color:'rgba(21,83,77,.34)'}})});

/* ---------- linked insight + severity rail ---------- */
function setInsight(title, rows, colour='#8EEB4F'){
  const box=$('insight');
  const safe=rows.slice(0,80);
  box.innerHTML=`<div><strong>${title}</strong><span>${rows.length} نقطة مرتبطة</span><button class="reset" id="resetInsight">إظهار الكل</button><div class="detail-grid">${safe.map(p=>`<div class="detail-item" style="--k:${SEV[p.v].c}"><b>${p.id}</b> · ${p.d}<br><small>${SEC[p.s].n} · ${SEV[p.v].n}</small></div>`).join('')||'<small>لا توجد نقاط مطابقة للتحديد الحالي</small>'}</div></div>`;
  $('resetInsight').onclick=()=>{insightFilter=null;selCat.clear();D.cats.forEach((_,i)=>selCat.add(i));update(false);setInsight('تفاصيل البيانات المرتبطة',P.filter(vis));};
}
function renderSeverityBar(F){
  $('severityBar').innerHTML=SEV.map((s,v)=>`<button class="sev-btn ${selSev.has(v)?'active':''}" data-v="${v}" style="--k:${s.c}"><i class="dot"></i><span>${s.n}</span><b class="count">${F.filter(p=>p.v==v).length}</b></button>`).join('')+`<button class="sev-reset">الكل</button>`;
  document.querySelectorAll('.sev-btn').forEach(b=>b.onclick=()=>{const v=+b.dataset.v;if(selSev.size==3){selSev.clear();selSev.add(v)}else if(selSev.has(v)){selSev.delete(v);if(!selSev.size)SEV.forEach((_,i)=>selSev.add(i))}else selSev.add(v);update(true)});
  document.querySelector('.sev-reset').onclick=()=>{SEV.forEach((_,i)=>selSev.add(i));update(true)};
}
function chartRows(kind, index, dataset){
  if(kind==='sev')return P.filter(p=>p.v===index);
  if(kind==='sector')return P.filter(p=>p.s===index);
  if(kind==='cat')return P.filter(p=>p.c===index);
  if(kind==='district')return P.filter(p=>p.d===index);
  if(kind==='sectorSev')return P.filter(p=>p.s===index&&p.v===dataset);
  return P;
}
function focusChart(kind,index,dataset,title){
  const rows=chartRows(kind,index,dataset); insightFilter={kind,index,dataset};
  if(kind!=='cat'){selCat.clear();D.cats.forEach((_,i)=>selCat.add(i))}
  if(kind==='sev'){selSev.clear();selSev.add(index)}
  if(kind==='sector'||kind==='sectorSev'){selSec.clear();selSec.add(index)}
  if(kind==='cat'){selCat.clear();selCat.add(index)}
  update(false);setInsight(title,rows);
}

// جعل كل تقسيم في الرسوم البيانية قابلاً للنقر لعرض بياناته
ch.c1.options.onClick=(_,els)=>{if(els[0])focusChart('sev',els[0].index,null,SEV[els[0].index].n)};
ch.c2.options.onClick=(_,els)=>{if(els[0]){const label=ch.c2.data.labels[els[0].index];focusChart('district',label,null,`بيانات الحي: ${label}`)}};
ch.c3.options.onClick=(_,els)=>{if(els[0])focusChart('sector',els[0].index,null,`بيانات قطاع ${SEC[els[0].index].n}`)};
ch.c4.options.onClick=(_,els)=>{if(els[0])focusChart('cat',els[0].index,null,`بيانات المشكلة: ${D.cats[els[0].index]}`)};
ch.c5.options.onClick=(_,els)=>{if(els[0])focusChart('sectorSev',els[0].index,els[0].datasetIndex,`${SEV[els[0].datasetIndex].n} · ${SEC[els[0].index].n}`)};
ch.c6.options.onClick=(_,els)=>{if(els[0])focusChart('sector',els[0].index,null,`نسبة الخطورة العالية · ${SEC[els[0].index].n}`)};

function resetDashboard(){
  SEC.forEach((_,i)=>{selSec.add(i);selEq.add(i);selMat.forEach(m=>m.add(i))});
  SEV.forEach((_,i)=>selSev.add(i));D.cats.forEach((_,i)=>selCat.add(i));
  showProp=true;roadMode=false;insightFilter=null;update(true);setInsight('تفاصيل البيانات المرتبطة',P.filter(vis));
}
function renderRoadCard(){
  const selected=[...selSec];
  const km=selected.length===SEC.length?roadKmTotal:selected.reduce((t,i)=>t+roadKmBySec[i],0);
  const roadCount=P.filter(p=>baseVis(p)&&nearAxialRoad(p)).length;
  $('roadCard').innerHTML=`<div class="road-title"><span class="road-icon" aria-hidden="true"><i></i></span><div><h3>الطرق المحورية</h3><small class="road-subtitle">${roadMode?'مفعّل · نقاط ضمن 70 م':'اضغط لإظهار نقاط الطرق المحورية'}</small></div></div><div class="road-points"><span class="points-icon" aria-hidden="true"><i></i></span><span class="road-count-label">إجمالي نقاط الطرق المحورية</span><b class="road-count-value">${roadCount}</b></div><div class="road-total"><span>إجمالي أطوال الطرق (المحورية)</span><strong>${km.toFixed(2)} <small>كم</small></strong></div>`;
  $('roadCard').classList.toggle('active',roadMode);
  $('roadCard').onclick=()=>{if(roadMode){roadMode=false;resetDashboard();return}roadMode=true;insightFilter=null;update(true);setInsight('نقاط الطرق المحورية ضمن نطاق 70 مترًا',P.filter(vis));};
}
document.getElementById('resetHeader').onclick=resetDashboard;

/* ---------- controls ---------- */
// أول ضغطة تعزل النطاق، وبعدها كل ضغطة تشغّل نطاقًا أو تفصله بشكل مستقل
function pick(set,i){if(set.size==SEC.length){set.clear();set.add(i)}else if(set.has(i)){set.delete(i);if(!set.size)SEC.forEach((_,k)=>set.add(k))}else set.add(i)}
function toggleSector(i){if(selSec.size===SEC.length){selSec.clear();selSec.add(i)}else if(selSec.has(i)){selSec.delete(i)}else selSec.add(i)}
const optRows=(kind,v,cs,set)=>SEC.map((s,i)=>`<div class="opt ${set.has(i)?'on':''} ${selSec.has(i)?'':'dim'}" data-k="${kind}" data-v="${v}" data-i="${i}" style="--c:${s.c}"><i class="ck"></i><span>${s.n}</span><b>${cs[i]}</b></div>`).join('');
// عدّاد متحرك للأرقام (يبدأ من آخر قيمة معروضة)
const lastVal={};let still=false,fresh=null;
function countTo(el,key,to,suf='',instant){
  const from=instant?to:(lastVal[key]??0);lastVal[key]=to;
  const id=el._cid=(el._cid||0)+1,t0=performance.now();
  el.textContent=from+suf;if(from==to)return;
  const f=t=>{if(el._cid!=id)return;const k=Math.min((t-t0)/600,1),e=1-Math.pow(1-k,3);el.textContent=Math.round(from+(to-from)*e)+suf;if(k<1)requestAnimationFrame(f)};
  requestAnimationFrame(f)}
// الضغط خارج أي قائمة منسدلة يغلقها
document.addEventListener('click',e=>{if(openDD.size&&!e.target.closest('.dd,.car,.pbtn,.pop')){openDD.clear();still=true;renderControls();still=false}});
function renderControls(){
  renderRoadCard();
  const ce=SEC.map((_,i)=>PR.filter(p=>p.s==i).length);
  $('secs').innerHTML=CARD_ORDER.map(i=>{const s=SEC[i];
    const a=[0,1,2].map(v=>P.filter(p=>p.s==i&&p.v==v).length), on=v=>selSev.has(v)&&selMat[v].has(i);
    const tot=a.reduce((t,n,v)=>t+(on(v)?n:0),0), pOn=showProp&&selEq.has(i);
    return `<div class="sec ${selSec.has(i)?'':'off'} ${still?'still':''}" data-i="${i}" style="--c:${s.c}">
      <div class="nm"><span>${s.n}</span><span style="font-size:11px;color:var(--mut)">${selSec.has(i)?'ظاهر':'مخفي'}</span></div>
      <div class="tot" data-i="${i}" data-n="${tot}">${tot}</div>
      <div class="bars">${a.map((n,v)=>`<div class="bar ${on(v)?'':'off'}" style="--k:${SEV[v].c}">${n}<i style="height:${Math.max(n/maxBase*30,2)}px"></i></div>`).join('')}<div class="bar ${pOn?'':'off'}" title="${PROP.n}" style="--k:${PROP.c}">${ce[i]}<i style="height:${Math.max(ce[i]/maxBase*30,2)}px"></i></div></div></div>`}).join('');
  document.querySelectorAll('.sec').forEach(e=>e.onclick=()=>{const i=+e.dataset.i;toggleSector(i);insightFilter=null;update(true);setInsight(`تفاصيل النطاقات المحددة`,P.filter(p=>selSec.has(p.s)&&selSev.has(p.v)&&selCat.has(p.c)));if(selSec.has(i))flash(i)});

  // كارت مستوى الخطورة: كل مستوى له قائمة منسدلة بالقطاعات
  $('sev').innerHTML='<h3>مستوى الخطورة</h3>'+SEV.map((s,v)=>{
    const cs=SEC.map((_,i)=>P.filter(p=>p.s==i&&p.v==v).length), n=cs.reduce((t,c,i)=>t+(selSec.has(i)&&selMat[v].has(i)?c:0),0), k='v'+v;
    return `<div class="lvl"><div class="chip ${selSev.has(v)?'':'off'}" data-v="${v}" style="--k:${s.c}"><em></em><span>${s.n}</span><b>${n}</b><button class="car ${openDD.has(k)?'op':''}" data-dd="${k}" title="القطاعات">▾</button></div>${openDD.has(k)?`<div class="dd ${fresh==k?'anim':''}">${optRows('v',v,cs,selMat[v])}</div>`:''}</div>`}).join('')+
   '<div style="display:flex;gap:6px;margin-top:2px"><button id="all">إظهار الكل</button><button id="none">إخفاء الكل</button></div>';

  // كارت مواقع تجمع المعدات: قائمة القطاعات + المقاول المسؤول + أقرب مساندة وقت الذروة
  const ne=ce.reduce((t,c,i)=>t+(selSec.has(i)&&selEq.has(i)?c:0),0);
  const ids=SEC.map((_,i)=>i).filter(i=>selSec.has(i)&&selEq.has(i));
  const cn=n=>conName(n)||'<span style="opacity:.65;font-style:italic;font-weight:500">لم يُحدَّد بعد</span>';
  const resp=!showProp?'<div class="rs" style="--c:#999">المواقع مخفية، اضغط الزر أعلاه لإظهارها</div>':!ids.length?'<div class="rs" style="--c:#999">اختر قطاعًا لعرض بيانات المسؤولية</div>':ids.map(i=>{
    const s=SEC[i],sp=SUP[i],c=CON[s.n]||{};
    return `<div class="rs" style="--c:${s.c}"><div class="rn"><i></i>${s.n}<small>${ce[i]} موقع</small></div>
      <div class="rl"><span>المقاول المسؤول</span><b>${cn(s.n)}${c.phone?` <a class="tel" href="tel:${c.phone}">📞</a>`:''}</b></div>
      <div class="rl"><span>${ce[i]?'الأقرب للمساندة وقت الذروة':'أقرب موقع تجمع يخدم القطاع'}</span><b>${sp?`${SEC[sp.q.s].n} · ${sp.q.id} · ${sp.d.toFixed(1)} كم`:'—'}</b></div>
      ${sp?`<div class="rl"><span>مقاول المساندة</span><b>${cn(SEC[sp.q.s].n)}</b></div>`:''}</div>`}).join('');
  $('eq').innerHTML=`<h3>${PROP.n} <span class="tag">مقترح</span></h3>
    <div class="lvl"><div class="chip ${showProp?'':'off'}" id="chipP" style="--k:${PROP.c}"><em></em><span>إظهار المواقع على الخريطة</span><b>${ne}</b><button class="car ${openDD.has('e')?'op':''}" data-dd="e" title="القطاعات">▾</button></div>${openDD.has('e')?`<div class="dd ${fresh=='e'?'anim':''}">${optRows('e',0,ce,selEq)}</div>`:''}</div>
    <button class="pbtn ${openDD.has('r')?'op':''}" data-dd="r"><span>المقاول المسؤول والمساندة وقت الذروة</span><i>▾</i></button>${openDD.has('r')?`<div class="pop ${fresh=='r'?'anim':''}"><div class="resp">${resp}</div></div>`:''}`;

  document.querySelectorAll('.chip[data-v]').forEach(e=>e.onclick=()=>{const v=+e.dataset.v;selSev.has(v)?selSev.delete(v):selSev.add(v);update(true)});
  $('chipP').onclick=()=>{showProp=!showProp;update(true)};
  document.querySelectorAll('.car,.pbtn').forEach(b=>b.onclick=ev=>{ev.stopPropagation();const k=b.dataset.dd,was=openDD.has(k);openDD.clear();if(!was){openDD.add(k);fresh=k}still=true;renderControls();still=false;fresh=null});
  document.querySelectorAll('.opt').forEach(o=>o.onclick=()=>{const i=+o.dataset.i;
    if(o.dataset.k=='v'){const v=+o.dataset.v;pick(selMat[v],i);selSev.add(v)}else{pick(selEq,i);showProp=true}update(true);flash(i)});
  $('all').onclick=()=>{SEC.forEach((_,i)=>{selSec.add(i);selEq.add(i);selMat.forEach(m=>m.add(i))});[0,1,2].forEach(v=>selSev.add(v));showProp=true;update(true)};
  $('none').onclick=()=>{selSec.clear();update(false)};
  document.querySelectorAll('.tot').forEach(e=>countTo(e,'t'+e.dataset.i,+e.dataset.n,'',still));
}

/* ---------- update ---------- */
function update(fit){
  const F=P.filter(vis);
  renderControls();
  renderSeverityBar(F);
  const hi=F.filter(p=>p.v==0).length;
  countTo($('k1'),'k1',F.length);countTo($('k2'),'k2',hi);countTo($('k3'),'k3',F.length?Math.round(hi/F.length*100):0,'%');
  // map
  secLayers.forEach(l=>l.setStyle({opacity:selSec.has(l.idx)?1:.15,fillOpacity:selSec.has(l.idx)?.16:0}));
  ptLayer.clearLayers();propLayer.clearLayers();
  const PF=showProp?PR.filter(p=>selSec.has(p.s)&&selEq.has(p.s)):[];countTo($('k4'),'k4',PF.length);
  PF.forEach(p=>{
    const sp=p.sup;let line;
    L.marker([p.y,p.x],{zIndexOffset:1000,icon:L.divIcon({className:'',html:'<div class="eq">🚛</div>',iconSize:[34,34],iconAnchor:[17,17]})})
     .bindPopup(`<b>${p.id}</b> <span class="pill" style="background:${PROP.c};color:#fff">مقترح</span><br>${PROP.n}<br>القطاع: ${SEC[p.s].n}<br>المقاول المسؤول: ${conName(SEC[p.s].n)||'لم يُحدَّد بعد'}<br>${sp?`الأقرب للمساندة: ${sp.q.id} – ${SEC[sp.q.s].n} (${sp.d.toFixed(1)} كم)<br>مقاول المساندة: ${conName(SEC[sp.q.s].n)||'لم يُحدَّد بعد'}<br>`:''}الإحداثيات: ${p.y}, ${p.x}<br><a target="_blank" href="https://www.google.com/maps?q=${p.y},${p.x}">فتح الموقع في خرائط جوجل</a>`)
     .on('popupopen',()=>{if(sp)line=L.polyline([[p.y,p.x],[sp.q.y,sp.q.x]],{color:PROP.c,weight:4,dashArray:'9 7'}).addTo(map)})
     .on('popupclose',()=>{if(line)map.removeLayer(line)}).addTo(propLayer)});
  F.forEach(p=>{
    const m=L.circleMarker([p.y,p.x],{renderer:cv,radius:p.v==0?7:6,color:'#fff',weight:1.2,fillColor:SEV[p.v].c,fillOpacity:.95});
    m.bindPopup(`<b>${p.id}</b> <span class="pill" style="background:${SEV[p.v].c}">${SEV[p.v].n}</span><br>القطاع: ${SEC[p.s].n}<br>الحي: ${p.d}<br>المشكلة: ${p.p=='-'?'غير محددة':p.p}<br><a target="_blank" href="https://www.google.com/maps?q=${p.y},${p.x}">فتح الموقع في خرائط جوجل</a>`);
    ptLayer.addLayer(m);});
  syncRainTraps();
  if(fit&&(F.length||PF.length))map.fitBounds(L.latLngBounds(F.concat(PF).map(p=>[p.y,p.x])),{padding:[40,40],maxZoom:14});
  // charts
  ch.c1.data.datasets[0].data=cnt(F,p=>p.v,3);
  const dm={};F.forEach(p=>{(dm[p.d]??=[0,0,0])[p.v]++});
  const top=Object.entries(dm).sort((a,b)=>b[1].reduce((x,y)=>x+y)-a[1].reduce((x,y)=>x+y)).slice(0,8);
  ch.c2.data.labels=top.map(t=>t[0]);ch.c2.data.datasets.forEach((d,v)=>d.data=top.map(t=>t[1][v]));
  ch.c3.data.datasets[0].data=cnt(F,p=>p.s,SEC.length);
  ch.c4.data.datasets[0].data=cnt(F,p=>p.c,D.cats.length);
  ch.c5.data.datasets.forEach((d,v)=>d.data=SEC.map((_,s)=>F.filter(p=>p.s==s&&p.v==v).length));
  ch.c6.data.datasets[0].data=SEC.map((_,s)=>{const a=P.filter(p=>p.s==s);return selSec.has(s)?a.filter(p=>p.v==0).length/a.length*100:0});
  Object.values(ch).forEach(c=>c.update());
  if(!$('insight').querySelector('.detail-grid') && !insightFilter)setInsight('تفاصيل البيانات المرتبطة',F);
}
update(true);
setTimeout(()=>document.body.classList.remove('boot'),2400);
