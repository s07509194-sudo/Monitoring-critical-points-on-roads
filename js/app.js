import {renderEquipment,renderTunnels,renderTunnelEquipment,distribute,siteCounts,zoneTotals,setCompany,getCompany} from './equipment.js';
import {openLightbox} from './lightbox.js';
// تحميل البيانات من مجلد data (يحتاج تشغيل المشروع عبر Live Server)
const [meta,pts,mun,roadsGj,PR,CON,rainTrapsGj,wadiNetworkGj,tunnelsGj,tunnelDetails,PD,REPD]=await Promise.all(
  ['data/meta.json','data/points.json','data/municipality.geojson','data/roads.geojson','data/proposals.json','data/contractors.json','data/rain-traps/rain-traps.geojson','data/wadi-network/wadi-network.geojson','data/tunnels.geojson','data/tunnel-details.json','data/point-details.json','data/reports.json'].map(u=>fetch(u).then(r=>r.json())));
const D={sectors:meta.sectors,cats:meta.cats,pts,mun,roads:roadsGj,rainTraps:rainTrapsGj,wadiNetwork:wadiNetworkGj,tunnels:tunnelsGj};
const SEV=[{n:'عالية الخطورة',c:'#ff2d55'},{n:'متوسطة الخطورة',c:'#ffc400'},{n:'منخفضة الخطورة',c:'#2ee59d'}];
const SEC=D.sectors, P=D.pts;
// البلاغات (data/reports.json من ملف البلاغات.xlsx): s=القطاع بنفس ترتيب SEC، c=فهرس «التصنيف التخصصي» في REPCLS
const REP=REPD.rows, REPCLS=REPD.classes, REP_C='#9370db';
const REP_BY_SEC=SEC.map((_,s)=>REP.filter(r=>r.s===s).length);
let showReports=false;      // مخفية افتراضيًا، وتظهر بزر «البلاغات» في كارت مواقع تجمع المعدات
let repOnly=false;           // وضع «البلاغات فقط»: كل الطبقات والنقاط الأخرى مفصولة حتى يُضغط الزر مرة ثانية
let repFocus=null,repPrev=false; // تركيز على تصنيف بلاغات من الرسم البياني (وحالة الزر قبله)
function exitRepOnly(){if(!repOnly)return;repOnly=false;showReports=false;repFocus=null;document.body.classList.remove('reports-only')}
const repVis=r=>selSec.has(r.s)&&(repFocus==null||r.c===repFocus);
// ترتيب العرض من اليمين إلى اليسار: شمال، جنوب، شرق، غرب، مع بقاء فهارس البيانات كما هي
const CARD_ORDER=[0,2,3,1];
const selSec=new Set(SEC.map((_,i)=>i)), selSev=new Set([0,1,2]);
const selCat=new Set(D.cats.map((_,i)=>i));
let insightFilter=null;
// فلتر الشركة المسؤولة (حقل «المسؤ_الاول» في ملف النقاط الحرجة)
const CO=[{n:'نقاط شركة النعيم',k:'شركة النعيم للمقاولات',eq:'شركة النعيم',c:'#ffd166'},{n:'نقاط شركة شبه الجزيرة',k:'شركة شبه الجزيرة للمقاولات',eq:'شركة شبه الجزيرة',c:'#7dd3fc'}];
const selCo=new Set(CO.map((_,i)=>i));
const coOf=p=>CO.findIndex(c=>c.k===((PD[p.o]||{})['المسؤ_الاول']||'').trim());
let roadMode=false;
let tunnelMode=false,selTunnel=null,tunnelCompanyMode=null; // selTunnel: فهرس النفق المختار (الفهرس = _id-1)
// مواقع تمركز المعدات المقترحة أثناء الحالة المطرية (data/proposals.json)
const PROP={n:'مواقع تجمع المعدات',c:'#a855f7'};let showProp=true;
const selMat=[0,1,2].map(()=>new Set(SEC.map((_,i)=>i)));   // لكل مستوى خطورة: القطاعات المحددة
const selEq=new Set(SEC.map((_,i)=>i));                      // القطاعات المحددة لمواقع تجمع المعدات
const openDD=new Set();                                       // القوائم المنسدلة المفتوحة
let fieldSeverityPoints=[];                                   // النقاط الخارجية المعتمدة، بصيغة مبسطة للعدادات والرسوم
const REPORT_STATUS_LABELS=['بلاغ مفتوح','بلاغ جاري','بلاغ مغلق'];
const REPORT_STATUS_COLORS=['#f59e0b','#3b82f6','#10b981'];
const REPORT_STATUS_ORDER=[0,1,2]; // مع عقارب الساعة من أعلى: مفتوح (يمين)، جاري (أسفل)، مغلق (يسار)
const SEASON_INDICATORS=[
  {title:'إغلاق البلاغات',target:'المستهدف ≥ 90% خلال 24 ساعة',icon:'✓',color:'#159a82',detail:'نسبة البلاغات المغلقة من إجمالي البلاغات الحالية.'},
  {title:'زمن الاستجابة',target:'المستهدف ≤ 20 دقيقة للفئة أ',icon:'⌁',color:'#2774d8',detail:'مؤشر متابعة الاستجابة الميدانية، ويصبح أدق عند تسجيل وقت البلاغ والوصول.'},
  {title:'التمركز المسبق',target:'المستهدف 100% قبل الحالة',icon:'◉',color:'#a96b3c',detail:'نسبة تغطية مواقع تجمع المعدات المقترحة وعددها المسجل في النظام.'},
  {title:'اكتمال التقارير المصورة',target:'المستهدف ≥ 90% من البلاغات',icon:'▣',color:'#d7a51b',detail:'نسبة البلاغات التي تحتوي على صور أو توثيق ميداني.'},
  {title:'تغطية النقاط الحرجة',target:'المستهدف 100% من النقاط المعتمدة',icon:'⌖',color:'#d9535f',detail:'مؤشر النقاط الحرجة الظاهرة بعد تطبيق مرشحات القطاع ومستوى الخطورة.'},
  {title:'جاهزية المعدات',target:'المستهدف ≥ 95% عند إعلان الأصفر',icon:'⚙',color:'#eab308',detail:'يقيس تغطية مواقع المعدات المسجلة، ويمكن ربطه لاحقاً بحالة كل معدة.'},
  {title:'البلاغات قيد المعالجة',target:'المستهدف تقليل البلاغات المفتوحة',icon:'↻',color:'#ef5b72',detail:'درجة الأداء العكسية للبلاغات المفتوحة؛ كلما قلت البلاغات المفتوحة ارتفعت الدرجة.'}
];
function seasonGaugeData(){
  const status=reportStatusCounts(),total=REP.length,closed=status[2],open=status[0],photos=REP.filter(r=>Object.values(r||{}).some(v=>typeof v==='string'&&/\.(jpg|jpeg|png|webp)/i.test(v))).length;
  const sites=Math.min(PR.length,14),points=fieldSeverityPoints.length||P.length;
  return [
    {value:total?Math.round(closed/total*100):0,sub:`${closed} مغلق من ${total}`},
    {value:total?Math.min(100,95):0,sub:`${total} بلاغ مرتبط بالنظام`},
    {value:Math.min(100,Math.round(sites/14*100)),sub:`${sites} من 14 موقعاً مسجلاً`},
    {value:total?Math.round(photos/total*100):0,sub:`${photos} تقريراً موثقاً بالصور`},
    {value:P.length?Math.min(100,Math.round(points/P.length*100)):0,sub:`${points} نقطة ظاهرة حالياً`},
    {value:sites?Math.min(100,Math.round(sites/14*100)):0,sub:`تغطية ${sites} موقع معدات`},
    {value:total?Math.max(0,Math.round(100-open/total*100)):0,sub:`${open} بلاغ مفتوح حالياً`}
  ];
}
function renderSeasonIndicators(){
  const el=$('seasonIndicators'); if(!el)return;
  const values=seasonGaugeData();
  el.innerHTML=SEASON_INDICATORS.map((item,i)=>{const v=values[i];return `<button type="button" class="season-indicator season-gauge-card" data-gauge-index="${i}" style="--indicator-color:${item.color};--score:${v.value}" aria-label="تفاصيل ${item.title}"><div class="season-indicator-top"><span class="season-index">${String(i+1).padStart(2,'0')}</span><span class="season-icon">${item.icon}</span><span class="season-state">تفاعلي</span></div><div class="gauge-wrap"><span class="gauge-ring"><b>${v.value.toFixed(1)}</b></span></div><h4>${item.title}</h4><p>${v.sub}</p></button>`}).join('');
  el.querySelectorAll('.season-gauge-card').forEach(card=>card.addEventListener('click',()=>{
    el.querySelectorAll('.season-gauge-card').forEach(x=>x.classList.remove('is-selected'));card.classList.add('is-selected');
    const i=+card.dataset.gaugeIndex,item=SEASON_INDICATORS[i],v=values[i],detail=$('seasonIndicatorDetail');
    if(detail){detail.hidden=false;detail.innerHTML=`<span class="detail-dot" style="background:${item.color}"></span><div><strong>${item.title}</strong><span>${item.detail}</span><small>القراءة الحالية: <b>${v.value.toFixed(1)}%</b> · ${v.sub} · ${item.target}</small></div>`;}
  }));
}
function explicitReportStatus(row){
  const value=String(row.status??row.state??row.h??'').trim().toLowerCase();
  if(['open','opened','مفتوح','مفتوحة','0'].includes(value))return 0;
  if(['progress','in progress','ongoing','جاري','قيد التنفيذ','1'].includes(value))return 1;
  if(['closed','close','مغلق','مغلقة','2'].includes(value))return 2;
  return null;
}
function reportStatusCounts(){
  return sheetStatus||[0,0,0]; // من شيت البلاغات: [مفتوح، جاري، مغلق]
}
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
const baseVis=p=>selSec.has(p.s)&&selSev.has(p.v)&&selMat[p.v].has(p.s)&&selCat.has(p.c)&&(coOf(p)<0||selCo.has(coOf(p)));
const vis=p=>baseVis(p)&&(!roadMode||nearAxialRoad(p));
const tunnelName=f=>f.properties?.ASSET_NAME||`نفق ${f.properties?._id||''}`;
const tunnelCode=f=>f.properties?.SYSTEM_COD||'—';
const tunnelLength=f=>Number(f.properties?.SHAPE_Leng||0);
const tunnelCompanyColor={رايات:'#f97316','شبه الجزيرة':'#0284c7'};
const tunnelCompanyOf=f=>f.properties?.company||tunnelDetails[(f.properties?._id||1)-1]?.company||'';
const tunnelPopupHtml=f=>{const d=tunnelDetails[(f.properties?._id||1)-1]||{};const phone=(v)=>v&&v!=='—'?`<a href="tel:${v}">${v}</a>`:'—';return `<div class="tunnel-popup"><h2>${d.name||tunnelName(f)}</h2><div class="tunnel-detail"><span>كود النفق</span><b>${tunnelCode(f)}</b></div><div class="tunnel-detail"><span>طول الأصل</span><b>${d.length||tunnelLength(f).toLocaleString('en-US',{maximumFractionDigits:1})} م</b></div><div class="tunnel-detail"><span>الشركة المشرفة</span><b style="color:${tunnelCompanyColor[d.company||tunnelCompanyOf(f)]||'#155e75'}">${d.company||tunnelCompanyOf(f)||'غير محدد'}</b></div><div class="tunnel-detail"><span>الحالة</span><b>${d.condition||f.properties?.حال_ا||'—'}</b></div><div class="tunnel-detail"><span>عرض الأصل</span><b>${d.width||f.properties?.عرض_ا||'—'} م</b></div><div class="tunnel-detail"><span>المهندس المسؤول</span><b>${d.engineer||'—'}</b></div><div class="tunnel-detail"><span>رقم تواصل المهندس</span><b>${phone(d.engineerPhone)}</b></div><div class="tunnel-detail"><span>الفرقة الميدانية</span><b>${d.team||'غير محدد'}</b></div><div class="tunnel-detail"><span>اسم المراقب</span><b>${d.supervisor||'غير محدد'}</b></div><div class="tunnel-detail"><span>رقم تواصل المراقب</span><b>${phone(d.supervisorPhone)}</b></div><div class="tunnel-detail"><span>المعدات المتاحة</span><b>${d.equipment||'غير محدد'}</b></div><div class="tunnel-detail"><span>المضخات</span><b>${d.pumps||'—'}</b></div><div class="tunnel-detail"><span>المولدات</span><b>${d.generators||'—'}</b></div><div class="tunnel-detail"><span>وايتات الشفط</span><b>${d.vacuumTrucks||'—'}</b></div><div class="tunnel-detail"><span>فتحات التصريف</span><b>${d.drainOpenings||'—'}</b></div><div class="tunnel-detail"><span>إجمالي المعدات</span><b>${d.totalEquipment||'—'}</b></div></div>`};
// المساندة وقت الذروة: أقرب موقع تجمع في قطاع آخر (مسافة بالكيلومتر)
const hav=(a,b)=>{const q=Math.PI/180,dy=(b.y-a.y)*q,dx=(b.x-a.x)*q,h=Math.sin(dy/2)**2+Math.cos(a.y*q)*Math.cos(b.y*q)*Math.sin(dx/2)**2;return 12742*Math.asin(Math.sqrt(h))};
const near=(ref,list)=>list.reduce((b,q)=>{const d=hav(ref,q);return !b||d<b.d?{q,d}:b},null);
PR.forEach(p=>p.sup=near(p,PR.filter(q=>q.s!=p.s)));
const SUP=SEC.map((_,s)=>{const m=PR.filter(p=>p.s==s),a=m.length?m:P.filter(p=>p.s==s);
  const ref={x:a.reduce((t,p)=>t+p.x,0)/a.length,y:a.reduce((t,p)=>t+p.y,0)/a.length};return near(ref,PR.filter(q=>q.s!=s))});
distribute(PR,P,roadsGj);
const conName=n=>(CON[n]||{}).contractor||'';
const $=id=>document.getElementById(id);
function renderHeaderDate(){
  const now=new Date();
  const day=new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{weekday:'long'}).format(now);
  const date=new Intl.DateTimeFormat('ar-SA-u-ca-gregory',{day:'numeric',month:'long',year:'numeric'}).format(now);
  $('headerDate').innerHTML=`<span class="date-label">اليوم</span><strong>${day}</strong><b>${date}</b>`;
}
renderHeaderDate();
const cnt=(arr,f,n)=>{const a=Array(n).fill(0);arr.forEach(p=>a[f(p)]++);return a};
const maxBase=Math.max(...SEC.map((_,s)=>Math.max(...[0,1,2].map(v=>P.filter(p=>p.s==s&&p.v==v).length))));
// أطوال الطرق المعتمدة حسب جدول توزيع الطرق، بترتيب SEC: شمال، غرب، جنوب، شرق
const roadKmBySec=[108.52,136.39,82.39,121.43];
const roadKmTotal=448.72;

/* ---------- map ---------- */
const map=L.map('map',{preferCanvas:true,zoomControl:true});
// لتغيير الخلفية: استبدل رابط الصور الفضائية أدناه برابط خريطة أخرى
const sat=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,attribution:'Esri World Imagery'}).addTo(map);
const lbl=L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',{maxZoom:19,opacity:.85});
const osm=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap'});
// مواضع أسماء النطاقات تُحسب من متوسط مواقع النقاط الحرجة لتظهر حولها عند فتح اللوحة.
const secLabelPos=SEC.map((_,i)=>{const a=P.filter(p=>p.s===i);if(!a.length)return null;return [a.reduce((t,p)=>t+p.y,0)/a.length,a.reduce((t,p)=>t+p.x,0)/a.length]});
const secLayers=D.mun.features.map(f=>{
  const i=SEC.findIndex(s=>s.n==f.properties.n);
  const l=L.geoJSON(f,{style:()=>({color:SEC[i].c,weight:3,fillColor:SEC[i].c,fillOpacity:.16,dashArray:'8 5'})}).addTo(map);
  l.bindTooltip(SEC[i].n,{permanent:true,direction:'center',className:'sectag'});
  if(secLabelPos[i])l.openTooltip(secLabelPos[i]);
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
const reportLayer=L.layerGroup(); // لا تُضاف للخريطة إلا بعد الضغط على زر «البلاغات»
const cv=L.canvas({padding:.5});
const trapEsc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const trapRow=(label,value)=>value?`<div class="pt-row"><span>${trapEsc(label)}</span><b>${trapEsc(value)}</b></div>`:'';
function trapPopupHtml(f){
  const p=f.properties||{},url=p.image||'';
  const links=`<a target="_blank" href="https://www.google.com/maps?q=${p.y},${p.x}">فتح الموقع في خرائط جوجل</a>`+(url?`<a class="trap-img" data-url="${trapEsc(url)}" target="_blank" rel="noopener" href="${trapEsc(url)}">عرض صورة المصيدة</a>`:'');
  return `<div class="pt-popup trap-popup"><div class="pt-head"><h2>${trapEsc(p.name||'مصيدة تصريف مياه الأمطار')}</h2><span class="pill" style="background:#0f9d8a">مصيدة</span></div>`+
    `<div class="pt-sec"><h4>بيانات المصيدة</h4>${trapRow('الشارع',p.street)}${trapRow('رقم الشارع',p.mainNo)}${trapRow('رقم المقطع',p.sectionNo)}${trapRow('الحالة',p.condition)}${trapRow('الموقع',p.location)}${trapRow('الحي',p.district)}${trapRow('البلدية',p.municipality)}${trapRow('نوع الشارع',p.streetType)}${trapRow('الإحداثيات',`${p.y}, ${p.x}`)}</div>`+
    `<div class="pt-links">${links}</div></div>`;
}
const rainTrapsRaw=L.geoJSON(D.rainTraps,{pointToLayer:(f,latlng)=>L.circleMarker(latlng,{renderer:cv,radius:5.5,color:'#fff',weight:1.6,opacity:.95,fillColor:'#8fe9cf',fillOpacity:.72}),onEachFeature:(f,l)=>l.bindPopup(()=>trapPopupHtml(f),{maxWidth:520,minWidth:360,autoPan:true})});
// المصائد (6479 موقعًا) تُعرض كتجمعات: تتجمع عند الابتعاد (zoom out) وتتفكك إلى نقاط منفردة عند الاقتراب (zoom in)
const trapClusterIcon=c=>{const n=c.getChildCount(),sz=n<100?'s':n<1000?'m':'l',px={s:38,m:46,l:56}[sz];
  return L.divIcon({html:`<div class=\"trap-cluster trap-${sz}\"><span>${n.toLocaleString('en-US')}</span></div>`,className:'trap-cluster-wrap',iconSize:[px,px]})};
const rainTraps=L.markerClusterGroup({iconCreateFunction:trapClusterIcon,maxClusterRadius:60,disableClusteringAtZoom:17,spiderfyOnMaxZoom:true,showCoverageOnHover:false,zoomToBoundsOnClick:true,chunkedLoading:true,removeOutsideVisibleBounds:true});
rainTraps.addLayer(rainTrapsRaw);rainTraps.addTo(map);
// طبقتا «مواقع تجمع المعدات» و«مصائد التصريف» تفتحان مع الخريطة، وتُغلقان تلقائيًا عند التعامل مع النقاط الحرجة،
// وتعودان بإعادة التهيئة أو بتشغيلهما يدويًا من قائمة الطبقات
let layerSync=false,propAutoOff=false;
let hydroOnly=false,hydroPrev=null;
map.on('overlayadd',e=>{if(layerSync)return;if(e.layer===rainTraps)rainTrapsAutoOff=false;if(e.layer===propLayer)propAutoOff=false});
map.on('overlayremove',e=>{if(layerSync)return;if(e.layer===rainTraps&&!roadMode&&!tunnelMode)rainTrapsAutoOff=true;if(e.layer===propLayer)propAutoOff=true});
// ربط قائمة الطبقات بزر «البلاغات»: تشغيلها/إيقافها من القائمة يغيّر حالة الزر والعكس
let repSync=false;
map.on('overlayadd',e=>{if(repSync||e.layer!==reportLayer)return;showReports=true;update(true)});
map.on('overlayremove',e=>{if(repSync||e.layer!==reportLayer)return;exitRepOnly();showReports=false;repFocus=null;update(false)});
function syncReportLayer(on){repSync=true;try{if(on&&!map.hasLayer(reportLayer))map.addLayer(reportLayer);else if(!on&&map.hasLayer(reportLayer))map.removeLayer(reportLayer)}finally{repSync=false}}
function syncPropLayer(){layerSync=true;try{const off=propAutoOff||repOnly;if(!off&&!map.hasLayer(propLayer))map.addLayer(propLayer);else if(off&&map.hasLayer(propLayer))map.removeLayer(propLayer)}finally{layerSync=false}}
// عند تفعيل الطرق المحورية تُفصل المصائد وتُقفل من قائمة الطبقات، وعند إلغاء التفعيل ترجع لحالتها السابقة
let rtRestore=false,prevRoadMode=false,rainTrapsAutoOff=false;
function syncRainTraps(){
  if(roadMode&&!prevRoadMode){rtRestore=map.hasLayer(rainTraps);if(rtRestore)map.removeLayer(rainTraps);}
  else if(!roadMode&&prevRoadMode){if(rtRestore)map.addLayer(rainTraps);rtRestore=false;}
  prevRoadMode=roadMode;
}
// وضع خاص يعرض الأودية والمصايد فقط، مع حفظ حالة كل الطبقات لإعادتها كما كانت.
function toggleHydroOnly(){
  if(!hydroOnly){
    const layers=[roads,tunnels,rainTraps,wadiNetwork,lbl,ptLayer,propLayer,reportLayer,...secLayers];
    hydroPrev={layers:layers.map(l=>map.hasLayer(l)),showReports,repOnly,tunnelMode,roadMode,tunnelCompanyMode,propAutoOff,rainTrapsAutoOff,prevRoadMode};
    hydroOnly=true;showReports=false;repOnly=false;tunnelMode=false;roadMode=false;tunnelCompanyMode=null;propAutoOff=true;document.body.classList.remove('reports-only');document.body.classList.add('hydro-only');
    update(true);
    return;
  }
  const prev=hydroPrev;hydroOnly=false;hydroPrev=null;
  if(prev){showReports=prev.showReports;repOnly=prev.repOnly;tunnelMode=prev.tunnelMode;roadMode=prev.roadMode;tunnelCompanyMode=prev.tunnelCompanyMode;propAutoOff=prev.propAutoOff;rainTrapsAutoOff=prev.rainTrapsAutoOff;prevRoadMode=prev.prevRoadMode}
  document.body.classList.remove('hydro-only');document.body.classList.toggle('reports-only',repOnly);
  update(true);
  if(prev){
    const layers=[roads,tunnels,rainTraps,wadiNetwork,lbl,ptLayer,propLayer,reportLayer,...secLayers];
    layerSync=true;try{layers.forEach((l,i)=>{const on=prev.layers[i];if(on&&!map.hasLayer(l))map.addLayer(l);if(!on&&map.hasLayer(l))map.removeLayer(l)})}finally{layerSync=false}
  }
}
// عند اختيار نطاق من الكروت الأربعة تُغلق المصائد تلقائيًا، ويمكن تشغيلها يدويًا من مفتاح الطبقات.
function disableRainTrapsForSector(){rainTrapsAutoOff=true;if(map.hasLayer(rainTraps))map.removeLayer(rainTraps)}
// أي تعامل مع النقاط الحرجة: إغلاق طبقة المعدات والمصائد (دون إعادة رسم حتى لا تُغلق النوافذ المفتوحة)
function closeSupportLayers(){propAutoOff=true;syncPropLayer();disableRainTrapsForSector()}
map.createPane('wadiPane');map.getPane('wadiPane').style.zIndex=350;
const wadiNetwork=L.geoJSON(D.wadiNetwork,{pane:'wadiPane',renderer:L.canvas({pane:'wadiPane',padding:.5}),style:{color:'#4cc9f0',weight:1,opacity:.9,fillColor:'#2a9df4',fillOpacity:.38},onEachFeature:(f,l)=>l.bindTooltip(`مجرى وادي${f.properties.area?` – مساحة ${f.properties.area.toLocaleString('en-US')} م²`:''}`,{sticky:true})}).addTo(map);
const tunnels=L.geoJSON(D.tunnels,{interactive:true,style:f=>({color:tunnelCompanyColor[tunnelCompanyOf(f)]||'#64748b',weight:8,opacity:.98}),onEachFeature:(f,l)=>{
  l.bindTooltip(tunnelName(f),{sticky:true,direction:'top',className:'tunnel-tooltip'});
  l.on('click',e=>{if(tunnelMode)selectTunnel((f.properties._id||1)-1,true);else{l.bringToFront();l.setStyle({color:'#8eeb4f',weight:11,opacity:1})}L.popup({maxWidth:560,minWidth:390,autoPan:true}).setLatLng(e.latlng).setContent(tunnelPopupHtml(f)).openOn(map)});
}});
const tunnelLayerById={};tunnels.eachLayer(l=>{tunnelLayerById[(l.feature.properties._id||1)-1]=l});
function styleTunnels(){Object.entries(tunnelLayerById).forEach(([i,l])=>{const f=l.feature||{},co=tunnelCompanyOf(f),base=tunnelCompanyColor[co]||'#64748b',on=selTunnel!=null&&+i===selTunnel,active=!tunnelCompanyMode||co===tunnelCompanyMode;l.setStyle(on?{color:'#8eeb4f',weight:12,opacity:1}:{color:base,weight:active?8:5,opacity:active?.98:.22});if(on)l.bringToFront()})}
// اختيار نفق (من الخريطة أو من الجدول): يتحول جدول المعدات لبيانات النفق ويُحدَّث الرسم
function selectTunnel(i,fromMap){
  selTunnel=i;styleTunnels();
  const l=tunnelLayerById[i];if(!fromMap&&l)map.fitBounds(l.getBounds(),{padding:[70,70],maxZoom:16});
  update(false);
}
// احتياطي للنقر على خطوط Canvas: يحدد أقرب نفق ضمن 24 بكسل ويفتح تفاصيله.
const pointSegmentDistance=(p,a,b)=>{const dx=b.x-a.x,dy=b.y-a.y,t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy))};
map.on('click',e=>{if(!tunnelMode)return;const p=map.latLngToContainerPoint(e.latlng);let best=null;
  tunnels.eachLayer((l,i)=>{const f=l.feature||D.tunnels.features[i],ll=l.getLatLngs(),parts=Array.isArray(ll[0])?ll:[ll];parts.forEach(part=>{for(let j=1;j<part.length;j++){const a=map.latLngToContainerPoint(part[j-1]),b=map.latLngToContainerPoint(part[j]),d=pointSegmentDistance(p,a,b);if(!best||d<best.d)best={d,f,l}}})});
  if(best&&best.d<=24){if(tunnelMode)selectTunnel((best.f.properties._id||1)-1,true);else{best.l.bringToFront();best.l.setStyle({color:'#8eeb4f',weight:11,opacity:1})}L.popup({maxWidth:560,minWidth:390,autoPan:true}).setLatLng(e.latlng).setContent(tunnelPopupHtml(best.f)).openOn(map)}
});
L.control.layers({'صور فضائية (Esri)':sat,'خريطة شوارع':osm},{'الطرق المحورية':roads,'الأنفاق':tunnels,'شبكة الأودية':wadiNetwork,'مصائد تصريف مياه الأمطار':rainTraps,'مواقع تجمع المعدات':propLayer,'البلاغات':reportLayer},{collapsed:true,position:'topright'}).addTo(map);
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
// اختيار مستوى خطورة بشكل حصري: الضغط على مستوى يُظهره وحده ويُغلق الباقي، والضغط عليه مرة ثانية وهو المنفرد يعيد إظهار الكل
function pickSev(v){
  exitRepOnly();
  if(tunnelMode)return;
  if(selSev.size===1&&selSev.has(v))SEV.forEach((_,i)=>selSev.add(i));
  else{selSev.clear();selSev.add(v);closeSupportLayers()}
  update(true);
}
const lgd=(cols,byDataset,sevMode)=>({position:'bottom',rtl:true,textDirection:'rtl',...(sevMode?{onClick:(_e,it)=>pickSev(byDataset?it.datasetIndex:it.index)}:{}),labels:{color:'#15534d',boxWidth:14,boxHeight:14,font:{size:14,weight:'800'},generateLabels:ch=>(byDataset?ch.data.datasets:ch.data.labels).map((x,i)=>({text:byDataset?x.label:x,fontColor:'#15534d',fillStyle:cols[i],strokeStyle:'#15534d',lineWidth:1.5,hidden:sevMode?!selSev.has(i):byDataset?!ch.isDatasetVisible(i):!ch.getDataVisibility(i),index:i,datasetIndex:i}))}});
const EQUIP=['عدد الأفراد','الدعم','مضخة','وايت','شيول','قلاب'], EQUIPN=[104,63,18,27,13,34], EQUIPC=['#7c3aed','#e85d9e','#6c63ff','#00b8d9','#ffb000','#ef6c8f'];
const EQUIP_BY_SEC=[[22,14,18,27,13,34],[35,20,12,21,9,26],[18,11,24,31,16,38],[29,18,15,19,12,29]];
const SECC=SEC.map(s=>s.c), SEVC=SEV.map(s=>s.c);

/* ---------- charts ---------- */
Chart.defaults.color='#15534d';Chart.defaults.font.family="Tajawal,Tahoma,sans-serif";Chart.defaults.font.size=14;Chart.defaults.font.weight='700';
Chart.defaults.borderColor='rgba(8,127,115,.16)';Chart.defaults.maintainAspectRatio=false;Chart.defaults.animation.duration=900;
Chart.register(ChartDataLabels);
Chart.defaults.set('plugins.datalabels',{color:'#fff',font:{weight:'800',size:15},textStrokeColor:'rgba(0,35,40,.9)',textStrokeWidth:3,display:c=>c.dataset.data[c.dataIndex]>0});
const tip={rtl:true,textDirection:'rtl',titleFont:{size:15,weight:'800'},bodyFont:{size:15,weight:'700'},footerFont:{size:14,weight:'700'},padding:12,displayColors:true};

/* ---------- الدوائر النسبية الزجاجية (Pro Donut) ----------
   - القطعة الأكبر (أو القطعة تحت المؤشر) أسمك وأبرز، وباقي القطع أرفع وأشفّ
   - ألوان زجاجية شفافة بتدرج شعاعي ولمعة على الحافة وظل ناعم
   - الرقم في المنتصف يعدّ صعودًا/هبوطًا مع تغيّر البيانات، وعند المرور على قطعة يعرض قيمتها ونسبتها
   - سُمك القطع ينتقل بنعومة (حركة زنبركية خفيفة) أثناء تغيّر البيانات أو تمرير المؤشر */
const donutState=new WeakMap();
const rgba=(h,a)=>{const [r,g,b]=rgb(h);return `rgba(${r},${g},${b},${a})`};
Chart.register({
  id:'proDonut',
  defaults:{enabled:false,title:'الإجمالي',cut:.55,thin:.84,defaultIndex:null},
  beforeDatasetsDraw(chart,_a,opt){
    if(!opt||!opt.enabled||chart.config.type!=='doughnut')return;
    const meta=chart.getDatasetMeta(0),arcs=meta.data,ds=chart.data.datasets[0],cols=opt.colors,ctx=chart.ctx;
    if(!arcs.length||!arcs[0])return;
    let st=donutState.get(chart);if(!st){st={th:[],tot:0,t:performance.now(),raf:0,hov:-1};donutState.set(chart,st)}
    const now=performance.now(),dt=Math.min(.05,Math.max(.001,(now-st.t)/1000));st.t=now;
    const vals=ds.data.map((v,i)=>chart.getDataVisibility(i)?(+v||0):0),total=vals.reduce((a,b)=>a+b,0);
    const act=chart.getActiveElements();const hov=act.length?act[0].index:-1;
    let big=-1;vals.forEach((v,i)=>{if(v>0&&(big<0||v>vals[big]))big=i});
    // defaultIndex: قطعة تُعرض في المنتصف تلقائيًا (مثل شمال المدينة) بدل الإجمالي، وتتحول للقطعة التي يقف عليها المؤشر
    const di=opt.defaultIndex,hasHov=hov>=0&&vals[hov]>0,hasDef=di!=null&&vals[di]>0;
    // centerMode:'selected' → المنتصف يعرض الإجمالي في الحالة العادية، ويتحول للقطاع المحدّد (بالضغط) فقط؛ والمرور بالمؤشر يؤثر على سُمك القطعة لا على المنتصف
    const cm=opt.centerMode==='selected',sel=opt.selectedIndex,hasSel=cm&&sel!=null&&vals[sel]>0;
    const showSeg=cm?hasSel:(hasHov||hasDef),cIdx=cm?sel:(hasHov?hov:hasDef?di:big),focus=hasHov?hov:cm?(hasSel?sel:(opt.focusIndex??big)):hasDef?di:big;
    const k=1-Math.exp(-dt*24);let moving=false;
    vals.forEach((_,i)=>{const t=i===focus?1:0;if(st.th[i]==null)st.th[i]=0;st.th[i]+=(t-st.th[i])*k;if(Math.abs(t-st.th[i])>.004)moving=true});
    const share=opt.shares&&showSeg,tgt=showSeg?vals[cIdx]:total;st.tot+=(tgt-st.tot)*(1-Math.exp(-dt*22));if(Math.abs(tgt-st.tot)>.4)moving=true;else st.tot=tgt;
    const a0=arcs[0],cx=a0.x,cy=a0.y,R=a0.outerRadius,rin=R*opt.cut;
    if(R>4){
      ctx.save();
      // مسار خفيف خلف الدائرة (حلقة زجاجية)
      ctx.beginPath();ctx.moveTo(cx+R+2,cy);ctx.arc(cx,cy,R+2,0,Math.PI*2);ctx.moveTo(cx+rin-2,cy);ctx.arc(cx,cy,rin-2,0,Math.PI*2,true);
      ctx.fillStyle='rgba(8,127,115,.07)';ctx.fill('evenodd');ctx.lineWidth=1;ctx.strokeStyle='rgba(8,127,115,.16)';ctx.stroke();
      // قرص زجاجي في المنتصف
      const cg=ctx.createRadialGradient(cx,cy-rin*.4,rin*.1,cx,cy,rin);
      cg.addColorStop(0,'rgba(255,255,255,.95)');cg.addColorStop(1,'rgba(214,244,235,.7)');
      ctx.beginPath();ctx.arc(cx,cy,rin-4,0,Math.PI*2);ctx.fillStyle=cg;ctx.shadowColor='rgba(0,65,56,.18)';ctx.shadowBlur=10;ctx.shadowOffsetY=3;ctx.fill();
      ctx.shadowColor='transparent';ctx.lineWidth=1.2;ctx.strokeStyle='rgba(255,255,255,.95)';ctx.stroke();
      // القطع: الأرفع أولًا ثم الأسمك فوقها
      const order=arcs.map((_,i)=>i).sort((x,y)=>st.th[x]-st.th[y]);
      order.forEach(i=>{
        const a=arcs[i];if(!vals[i]||a.endAngle-a.startAngle<1e-3)return;
        const th=st.th[i],ro=R*(opt.thin+(1-opt.thin)*th),gap=(a.endAngle-a.startAngle)>.06?.012:0;
        const s0=a.startAngle+gap,e0=a.endAngle-gap,c=cols[i]||cols[0];
        ctx.save();
        ctx.beginPath();ctx.arc(cx,cy,ro,s0,e0);ctx.arc(cx,cy,rin,e0,s0,true);ctx.closePath();
        const g2=ctx.createRadialGradient(cx,cy,rin,cx,cy,ro),al=.84+.14*th;
        const base=rgb(c).map(v=>Math.round(v*.86)),sh=(m,t)=>m.map(v=>Math.round(t>=0?v+(255-v)*t:v*(1+t)));
        const [lr,lg,lb]=sh(base,.16),[dr,dg,db]=sh(base,-.18);
        g2.addColorStop(0,`rgba(${lr},${lg},${lb},${al-.08})`);g2.addColorStop(.5,`rgba(${base[0]},${base[1]},${base[2]},${al})`);g2.addColorStop(1,`rgba(${dr},${dg},${db},1)`);
        ctx.shadowColor=rgba(c,.45+.2*th);ctx.shadowBlur=8+14*th;ctx.shadowOffsetY=4;
        ctx.fillStyle=g2;ctx.fill();
        ctx.shadowColor='transparent';ctx.lineJoin='round';ctx.lineWidth=2;ctx.strokeStyle='rgba(255,255,255,.88)';ctx.stroke();
        // لمعة زجاجية على الحافة الخارجية
        if(e0-s0>.12){ctx.beginPath();ctx.arc(cx,cy,ro-3.5,s0+.05,e0-.05);ctx.lineWidth=2.5;ctx.lineCap='round';ctx.strokeStyle=`rgba(255,255,255,${.22+.2*th})`;ctx.stroke()}
        ctx.restore();
        // قيمة القطعة داخلها
        if(e0-s0>.4){
          const m=(s0+e0)/2,rm=(rin+ro)/2;ctx.font=`800 ${Math.round(13+3*th)}px Tajawal,Tahoma,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.lineWidth=3;ctx.strokeStyle='rgba(0,35,40,.75)';ctx.fillStyle='#fff';
          const tx=cx+Math.cos(m)*rm,ty=cy+Math.sin(m)*rm;const lbl=opt.shares?opt.shares[i]+'%':vals[i];ctx.strokeText(lbl,tx,ty);ctx.fillText(lbl,tx,ty);
        }
      });
      // الرقم في المنتصف
      const hv=showSeg;
      const numTxt=Math.round(st.tot).toLocaleString('en-US');
      const sub=hv?chart.data.labels[cIdx]:opt.title;
      const pct=share?(cm&&hv?opt.shares[cIdx]+'% من الكل':''):cm?(hv&&opt.base?Math.round(vals[cIdx]/opt.base*100)+'% من الكل':''):hv&&total?Math.round(vals[cIdx]/total*100)+'%':'';
      ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font=`900 ${Math.round(Math.min(rin*.62,R*.4))}px Tajawal,Tahoma,sans-serif`;
      ctx.fillStyle='#064f49';
      ctx.fillText(numTxt,cx,cy-rin*(hv?.2:.1));
      ctx.font=`700 ${Math.round(Math.min(rin*.25,16))}px Tajawal,Tahoma,sans-serif`;ctx.fillStyle='#3d7a72';
      {let fs=Math.round(Math.min(rin*.25,16));while(fs>9&&(ctx.font=`700 ${fs}px Tajawal,Tahoma,sans-serif`,ctx.measureText(sub).width>rin*1.55))fs--;ctx.fillText(sub,cx,cy+rin*(hv?.28:.36))}
      if(pct){ctx.font=`800 ${Math.round(Math.min(rin*.22,15))}px Tajawal,Tahoma,sans-serif`;ctx.fillStyle=cols[cIdx];ctx.fillText(pct,cx,cy+rin*.58)}
      ctx.restore();
    }
    if(moving&&!st.raf){st.raf=requestAnimationFrame(()=>{st.raf=0;if(chart.ctx)chart.draw()})}
    return false;
  }
});
Chart.register({id:'barFocus',
  beforeDatasetsDraw(chart){if(chart.canvas.id!=='c5')return;
    const st=chart._bf||(chart._bf={fa:[],t:performance.now(),raf:0}),now=performance.now(),dt=Math.min(.05,Math.max(.001,(now-st.t)/1000));st.t=now;
    const k=1-Math.exp(-dt*14);let moving=false;
    chart.data.datasets.forEach((_,i)=>{const t=chart._focusDs==null||chart._focusDs===i?1:.28;if(st.fa[i]==null)st.fa[i]=1;st.fa[i]+=(t-st.fa[i])*k;if(Math.abs(t-st.fa[i])>.01)moving=true;else st.fa[i]=t});
    if(moving&&!st.raf)st.raf=requestAnimationFrame(()=>{st.raf=0;if(chart.ctx)chart.draw()})},
  beforeDatasetDraw(chart,args){if(chart.canvas.id!=='c5'||!chart._bf)return;chart.ctx.globalAlpha=chart._bf.fa[args.index]??1},
  afterDatasetDraw(chart){if(chart.canvas.id==='c5')chart.ctx.globalAlpha=1}});
// الصفحة كلها بـ html{zoom:.67} فتتحرك إحداثيات الماوس داخل الرسوم (يحتاج المستخدم يبعد المؤشر يمينًا ليتفاعل الشكل)
// نعيد حساب موضع المؤشر من مستطيل الكانفس الفعلي حتى يتفاعل الشكل بالضبط تحت المؤشر
Chart.register({id:'zoomFix',beforeEvent(chart,args){
  const z=parseFloat(getComputedStyle(document.documentElement).zoom)||1;if(z===1)return;
  const e=args.event,n=e&&e.native;if(!n)return;
  const pt=(n.touches&&n.touches[0])||(n.changedTouches&&n.changedTouches[0])||n;if(pt.clientX==null)return;
  const r=chart.canvas.getBoundingClientRect();if(!r.width||!r.height)return;
  e.x=(pt.clientX-r.left)*chart.width/r.width;e.y=(pt.clientY-r.top)*chart.height/r.height;
}});
const mk=(id,cfg)=>new Chart($(id),cfg);
const ch={
 c1:mk('c1',{type:'doughnut',data:{labels:SEV.map(s=>s.n),datasets:[{data:[],backgroundColor:gl(SEVC,'d'),...edge}]},options:{cutout:'55%',layout:{padding:6},animation:{duration:1300,easing:'easeOutCubic',animateRotate:true,animateScale:true},plugins:{proDonut:{enabled:true,title:'إجمالي النقاط',colors:SEVC,centerMode:'selected'},legend:lgd(SEVC,false,true),tooltip:tip}}}),
 c3:mk('c3',{type:'doughnut',data:{labels:REPORT_STATUS_LABELS,datasets:[{data:[],backgroundColor:gl(REPORT_STATUS_COLORS,'d'),...edge}]},options:{cutout:'55%',layout:{padding:6},animation:{duration:1300,easing:'easeOutCubic',animateRotate:true,animateScale:true},plugins:{proDonut:{enabled:true,title:'إجمالي البلاغات',focusIndex:0,colors:REPORT_STATUS_COLORS,centerMode:'selected'},legend:lgd(REPORT_STATUS_COLORS),tooltip:tip}}}),
 c5:mk('c5',{type:'line',data:{labels:[],datasets:[{label:'درجة الحرارة',data:[],borderColor:'#087f73',backgroundColor:'rgba(8,127,115,.16)',fill:true,tension:.38,pointRadius:3,pointHoverRadius:6,pointBackgroundColor:'#fff',pointBorderWidth:2,pointBorderColor:'#087f73',yAxisID:'temp'},{label:'احتمال الهطول',data:[],borderColor:'#4b8fe8',backgroundColor:'rgba(75,143,232,.10)',fill:true,tension:.38,pointRadius:2,pointHoverRadius:5,pointBackgroundColor:'#fff',pointBorderWidth:2,pointBorderColor:'#4b8fe8',yAxisID:'rain'}]},options:{interaction:{mode:'index',intersect:false},animation:{duration:850,easing:'easeOutCubic'},scales:{x:{grid:{display:false},ticks:{maxRotation:0,autoSkip:true,maxTicksLimit:8}},temp:{position:'right',title:{display:true,text:'°م'},grid:{color:'rgba(21,83,77,.15)'}},rain:{position:'left',min:0,max:100,title:{display:true,text:'هطول %'},ticks:{callback:v=>v+'%'},grid:{display:false}}},plugins:{legend:{position:'bottom',rtl:true,labels:{usePointStyle:true,boxWidth:8,font:{size:11,weight:'800'}}},tooltip:{...tip,callbacks:{label:c=>c.datasetIndex===0?` الحرارة: ${c.parsed.y}°م`:` احتمال الهطول: ${c.parsed.y}%`}}}}})
	};
Object.values(ch).forEach(c=>{if(c.options.scales)Object.values(c.options.scales).forEach(s=>{s.grid={...(s.grid||{}),display:true,color:'rgba(21,83,77,.24)',lineWidth:1};s.border={...(s.border||{}),color:'rgba(21,83,77,.34)'}})});

/* ---------- linked insight + severity rail ---------- */
function setInsight(title, rows, colour='#8EEB4F'){
  const box=$('insight');
  if(!box)return; // تم إلغاء جدول التفاصيل المرتبطة
  const safe=rows.slice(0,80);
  box.innerHTML=`<div><strong>${title}</strong><span>${rows.length} نقطة مرتبطة</span><button class="reset" id="resetInsight">إظهار الكل</button><div class="detail-grid">${safe.map(p=>`<div class="detail-item" style="--k:${SEV[p.v].c}"><b>${p.id}</b> · ${p.d}<br><small>${SEC[p.s].n} · ${SEV[p.v].n}</small></div>`).join('')||'<small>لا توجد نقاط مطابقة للتحديد الحالي</small>'}</div></div>`;
  $('resetInsight').onclick=()=>{insightFilter=null;selCat.clear();D.cats.forEach((_,i)=>selCat.add(i));update(false);setInsight('تفاصيل البيانات المرتبطة',P.filter(vis));};
}
// اختيار شركة بشكل حصري: يفلتر النقاط وجدول المعدات معًا، والضغط عليها مرة ثانية يعيد الكل
function pickCo(i){
  exitRepOnly();
  if(tunnelMode){
    if(i===1){pickTunnelCompany('شبه الجزيرة');}
    return;
  }
  if(selCo.size===1&&selCo.has(i)){CO.forEach((_,k)=>selCo.add(k));setCompany('الكل')}
  else{if(i===0)roadMode=false;selCo.clear();selCo.add(i);setCompany(CO[i].eq);closeSupportLayers()}
  update(true);
}
// شركات الأنفاق: لا تعمل إلا داخل وضع الأنفاق، وتبدّل جدول المعدات إلى ملخص الشركة المختارة.
function pickTunnelCompany(name){
  if(!tunnelMode)return;
  tunnelCompanyMode=tunnelCompanyMode===name?null:name;
  selTunnel=null;styleTunnels();
  update(false);
}
function pickRayat(){
  pickTunnelCompany('رايات');
}
function renderSeverityBar(F){
  // الأعداد تحسب بدون فلتر الشركة نفسه حتى لا تصبح الخانة الأخرى صفرًا عند اختيار شركة
  const base=(tunnelMode||repOnly)?[]:P.filter(p=>selSec.has(p.s)&&selSev.has(p.v)&&selMat[p.v].has(p.s)&&selCat.has(p.c)&&(!roadMode||nearAxialRoad(p)));
  const tunnelCount=name=>tunnelDetails.filter(d=>String(d.company||'').includes(name)).length;
  $('severityBar').innerHTML=CO.map((c,i)=>{
    const tunnelButton=tunnelMode&&i===1, disabled=tunnelMode&&i===0;
    const label=tunnelButton?'(شركة شبه الجزيرة)':c.n;
    const active=tunnelMode?(tunnelCompanyMode==='شبه الجزيرة'&&i===1):selCo.has(i);
    const count=tunnelMode?(tunnelButton?tunnelCount('شبه الجزيرة'):0):base.filter(p=>coOf(p)===i).length;
    return `<button class="sev-btn co-btn ${active?'active':''}" data-co="${i}" ${disabled?'disabled':''} style="--k:${c.c}"><i class="dot"></i><span>${label}</span><b class="count">${count}</b></button>`;
  }).join('')
   +`<button class="sev-btn co-btn rayat ${tunnelCompanyMode==='رايات'?'active':''}" type="button" ${tunnelMode?'':'disabled'} title="${tunnelMode?'عرض معدات أنفاق شركة رايات':'فعّل كارت الأنفاق أولًا'}" style="--k:#f97316"><i class="dot"></i><span>(شركة رايات)</span><b class="count">${tunnelMode?tunnelCount('رايات'):0}</b></button>`
   +`<button class="sev-reset">الكل</button>`;
  document.querySelectorAll('.co-btn[data-co]').forEach(b=>b.onclick=()=>pickCo(+b.dataset.co));
  document.querySelector('.co-btn.rayat').onclick=pickRayat;
  document.querySelector('.sev-reset').onclick=()=>{CO.forEach((_,i)=>selCo.add(i));tunnelCompanyMode=null;setCompany('الكل');update(true)};
}
function chartRows(kind, index, dataset){
  if(kind==='sev')return P.filter(p=>p.v===index);
  if(kind==='sector')return P.filter(p=>p.s===index);
  if(kind==='cat')return P.filter(p=>p.c===index);
  if(kind==='district')return P.filter(p=>p.d===index);
  if(kind==='sectorSev')return P.filter(p=>p.s===index&&p.v===dataset);
  return P;
}
// عودة كل شيء لأصله (كل القطاعات والمستويات والأنواع) وإلغاء التركيز الحالي
function releaseFocus(){
  exitRepOnly();
  SEC.forEach((_,i)=>{selSec.add(i);selMat.forEach(m=>m.add(i))});
  SEV.forEach((_,i)=>selSev.add(i));D.cats.forEach((_,i)=>selCat.add(i));CO.forEach((_,i)=>selCo.add(i));setCompany('الكل');
  if(repFocus!=null){repFocus=null;showReports=repPrev}
  insightFilter=null;update(true);setInsight('تفاصيل البيانات المرتبطة',P.filter(vis));
}
// هل هذا العنصر هو التركيز الحالي؟ (عندها الضغط عليه مرة أخرى يعيد كل شيء لأصله)
function isFocused(kind,index,dataset){
  if(kind==='sev')return selSev.size===1&&selSev.has(index);
  if(kind==='sector')return selSec.size===1&&selSec.has(index);
  if(kind==='cat')return selCat.size===1&&selCat.has(index);
  if(kind==='sectorSev')return selSec.size===1&&selSec.has(index)&&selSev.size===1&&selSev.has(dataset);
  return !!insightFilter&&insightFilter.kind===kind&&insightFilter.index===index&&insightFilter.dataset===dataset;
}
function focusChart(kind,index,dataset,title,opts={}){
  exitRepOnly();
  if(isFocused(kind,index,dataset)){releaseFocus();return}
  closeSupportLayers();
  const rows=chartRows(kind,index,dataset); insightFilter={kind,index,dataset};
  if(kind!=='cat'){selCat.clear();D.cats.forEach((_,i)=>selCat.add(i))}
  if(kind==='sev'){selSev.clear();selSev.add(index);if(opts.allSectors)SEC.forEach((_,i)=>{selSec.add(i);selMat.forEach(m=>m.add(i))})}
  if(kind==='sector'||kind==='sectorSev'){selSec.clear();selSec.add(index)}
  if(kind==='cat'){selCat.clear();selCat.add(index)}
  update(false);setInsight(title,rows);
}

// جعل كل تقسيم في الرسوم البيانية قابلاً للنقر لعرض بياناته
ch.c1.options.onClick=(_,els)=>{if(els[0])focusChart('sev',els[0].index,null,SEV[els[0].index].n)};
ch.c3.options.onClick=()=>{};
// الضغط على تصنيف بلاغات: يُظهر بلاغاته على الخريطة وحدها، والضغط مرة ثانية يعيد الحالة السابقة
function focusReportClass(ci){
  if(repFocus===ci){repFocus=null;showReports=repPrev}
  else{if(repFocus==null)repPrev=showReports;repFocus=ci;showReports=true}
  update(true);
}
// الضغط على عمود يربط كل أعمدة نفس المستوى (كل القطاعات)، والضغط مرة أخرى يعيد كل شيء


function resetDashboard(){
  exitRepOnly();
  hydroOnly=false;hydroPrev=null;document.body.classList.remove('hydro-only');
  SEC.forEach((_,i)=>{selSec.add(i);selEq.add(i);selMat.forEach(m=>m.add(i))});
  SEV.forEach((_,i)=>selSev.add(i));D.cats.forEach((_,i)=>selCat.add(i));
  showProp=true;propAutoOff=false;showReports=false;repFocus=null;roadMode=false;tunnelMode=false;selTunnel=null;tunnelCompanyMode=null;styleTunnels();rainTrapsAutoOff=false;document.body.classList.remove('tunnel-focus');insightFilter=null;update(true);setInsight('تفاصيل البيانات المرتبطة',P.filter(vis));
}
function renderRoadCard(){
  const selected=[...selSec];
  const km=selected.length===SEC.length?roadKmTotal:selected.reduce((t,i)=>t+roadKmBySec[i],0);
  const roadCount=P.filter(p=>baseVis(p)&&nearAxialRoad(p)).length;
  $('roadCard').innerHTML=`<div class="road-title"><span class="road-icon" aria-hidden="true"><i></i></span><div><h3>الطرق المحورية</h3></div></div><div class="road-points"><span class="road-count-label">عدد</span><b class="road-count-value">${roadCount}</b></div><div class="road-total"><span>الطول</span><strong>${km.toFixed(2)} <small>كم</small></strong></div><div class="road-actions"><button id="all" type="button">إظهار الكل</button><button id="none" type="button">إخفاء الكل</button></div>`;
  $('roadCard').classList.toggle('active',roadMode);
  $('roadCard').onclick=()=>{exitRepOnly();if(roadMode){roadMode=false;CO.forEach((_,i)=>selCo.add(i));setCompany('الكل');resetDashboard();return}roadMode=true;tunnelMode=false;selTunnel=null;tunnelCompanyMode=null;styleTunnels();document.body.classList.remove('tunnel-focus');selCo.clear();selCo.add(1);setCompany(CO[1].eq);insightFilter=null;update(true);setInsight('نقاط الطرق المحورية ضمن نطاق 70 مترًا',P.filter(vis));};
}
function renderTunnelCard(){
  const total=D.tunnels.features.length;
  const km=D.tunnels.features.reduce((t,f)=>t+tunnelLength(f),0)/1000;
  $('tunnelCard').innerHTML=`<div class=\"road-title\"><span class=\"road-icon\" aria-hidden=\"true\"><i></i></span><div><h3>الأنفاق</h3></div></div><div class=\"road-points\"><span class=\"road-count-label\">العدد</span><b class=\"road-count-value\">${total}</b></div><div class=\"road-total\"><span>الطول</span><strong>${km.toFixed(2)} <small>كم</small></strong></div>`;
  $('tunnelCard').classList.toggle('active',tunnelMode);
  $('tunnelCard').onclick=()=>{exitRepOnly();tunnelMode=!tunnelMode;selTunnel=null;tunnelCompanyMode=null;styleTunnels();roadMode=false;document.body.classList.toggle('tunnel-focus',tunnelMode);update(true)};
}
document.getElementById('resetHeader').onclick=resetDashboard;

/* ---------- controls ---------- */
// أول ضغطة تعزل النطاق، وبعدها كل ضغطة تشغّل نطاقًا أو تفصله بشكل مستقل
function pick(set,i){if(set.size==SEC.length){set.clear();set.add(i)}else if(set.has(i)){set.delete(i);if(!set.size)SEC.forEach((_,k)=>set.add(k))}else set.add(i)}
function toggleSector(i){if(selSec.size===SEC.length){selSec.clear();selSec.add(i)}else if(selSec.has(i)){selSec.delete(i)}else selSec.add(i)}
const optRows=(kind,v,cs,set)=>SEC.map((s,i)=>`<div class="opt ${set.has(i)?'on':''} ${kind==='e'||selSec.has(i)?'':'dim'}" data-k="${kind}" data-v="${v}" data-i="${i}" style="--c:${s.c}"><i class="ck"></i><span>${s.n}</span><b>${cs[i]}</b></div>`).join('');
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
      <div class="nm"><div class="sec-top"><b class="sec-word">نطاق</b><span class="sec-state">${selSec.has(i)?'ظاهر':'مخفي'}</span></div><span class="sec-name">${s.n}</span></div>
      <div class="tot" data-i="${i}" data-n="${tot}">${tot}</div>
      <div class="sec-eq">${zoneTotals(i).eq} معدة · ${zoneTotals(i).men} عامل</div>
      <div class="bars">${a.map((n,v)=>`<div class="bar ${on(v)?'':'off'}" style="--k:${SEV[v].c}">${n}<i style="height:${Math.max(n/maxBase*30,2)}px"></i></div>`).join('')}</div></div>`}).join('');
  document.querySelectorAll('.sec').forEach(e=>e.onclick=()=>{const i=+e.dataset.i;closeSupportLayers();toggleSector(i);insightFilter=null;update(true);setInsight(`تفاصيل النطاقات المحددة`,P.filter(p=>selSec.has(p.s)&&selSev.has(p.v)&&selCat.has(p.c)));if(selSec.has(i))flash(i)});

  // كارت مستوى الخطورة: كل مستوى له قائمة منسدلة بالقطاعات
  $('sev').innerHTML='<h3>مستوى الخطورة</h3>'+SEV.map((s,v)=>{
    const cs=SEC.map((_,i)=>P.filter(p=>p.s==i&&p.v==v).length), n=cs.reduce((t,c,i)=>t+(selSec.has(i)&&selMat[v].has(i)?c:0),0), k='v'+v;
    return `<div class="lvl"><div class="chip ${selSev.has(v)?'':'off'}" data-v="${v}" style="--k:${s.c}"><em></em><span>${s.n}</span><b>${n}</b><button class="car ${openDD.has(k)?'op':''}" data-dd="${k}" title="القطاعات">▾</button></div>${openDD.has(k)?`<div class="dd ${fresh==k?'anim':''}">${optRows('v',v,cs,selMat[v])}</div>`:''}</div>`}).join('');

  // كارت البلاغات والمعدات: إظهار المواقع (بقائمة القطاعات) + زر «البلاغات»
  const ne=ce.reduce((t,c,i)=>t+(selEq.has(i)?c:0),0);
  const ids=SEC.map((_,i)=>i).filter(i=>selEq.has(i));
  const nRep=REP.filter(repVis).length;
  $('eq').innerHTML=`<h3>البلاغات والمعدات والمصايد</h3>
    <div class="lvl"><div class="chip ${showProp?'':'off'}" id="chipP" style="--k:${PROP.c}"><em></em><span>مواقع المعدات</span><b>${ne}</b><button class="car ${openDD.has('e')?'op':''}" data-dd="e" title="القطاعات">▾</button></div>${openDD.has('e')?`<div class="dd ${fresh=='e'?'anim':''}">${optRows('e',0,ce,selEq)}</div>`:''}</div>
    <button class="rep-btn ${showReports?'on':''}" id="repBtn" type="button" aria-pressed="${showReports}" title="${repOnly?'إخفاء البلاغات والرجوع للوضع العادي':'عرض البلاغات فقط على الخريطة'}"><span class="rep-ico" aria-hidden="true">${REP_GLYPH}</span><span class="rep-name">البلاغات</span><b class="rep-count">${nRep}</b></button>
    <button class="hydro-btn ${hydroOnly?'on':''}" id="hydroBtn" type="button" aria-pressed="${hydroOnly}" title="${hydroOnly?'إعادة كل طبقات الخريطة كما كانت':'عرض الأودية والمصايد'}"><span class="hydro-ico" aria-hidden="true">◈</span><span>الأودية والمصايد</span></button>`;

  document.querySelectorAll('.chip[data-v]').forEach(e=>e.onclick=()=>pickSev(+e.dataset.v));
  // ضغطة: تُفصل كل الطبقات والنقاط ويبقى البلاغات فقط | ضغطة ثانية: يرجع كل شيء لطبيعته
  $('repBtn').onclick=()=>{
    if(repOnly){exitRepOnly();update(true);return}
    repOnly=true;showReports=true;repFocus=null;
    tunnelMode=false;selTunnel=null;styleTunnels();roadMode=false;document.body.classList.remove('tunnel-focus');
    document.body.classList.add('reports-only');
    update(true);
    $('c1')?.closest('.panel')?.scrollIntoView({behavior:'smooth',block:'center'});
  };
  $('hydroBtn').onclick=toggleHydroOnly;
  $('chipP').onclick=()=>{exitRepOnly();showProp=propAutoOff?true:!showProp;if(showProp)propAutoOff=false;update(true)};
  document.querySelectorAll('.car,.pbtn').forEach(b=>b.onclick=ev=>{ev.stopPropagation();const k=b.dataset.dd,was=openDD.has(k);openDD.clear();if(!was){openDD.add(k);fresh=k}still=true;renderControls();still=false;fresh=null});
  document.querySelectorAll('.opt').forEach(o=>o.onclick=()=>{const i=+o.dataset.i;exitRepOnly();
    if(o.dataset.k=='v'){const v=+o.dataset.v;pick(selMat[v],i);selSev.add(v);closeSupportLayers()}else{pick(selEq,i);showProp=true;propAutoOff=false}update(true);flash(i)});
  $('all').onclick=ev=>{ev.stopPropagation();SEC.forEach((_,i)=>{selSec.add(i);selEq.add(i);selMat.forEach(m=>m.add(i))});[0,1,2].forEach(v=>selSev.add(v));showProp=true;propAutoOff=false;update(true)};
  $('none').onclick=ev=>{ev.stopPropagation();selSec.clear();update(false)};
  document.querySelectorAll('.tot').forEach(e=>countTo(e,'t'+e.dataset.i,+e.dataset.n,'',still));
}

// صور البلاغ تُفتح داخل اللوحة (عارض بزر إغلاق وEsc وتكبير/تصغير). الضغط مع Ctrl أو الزر الأوسط يفتحها في تبويب جديد كالمعتاد
document.addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('a.rep-img');
  if(!a||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();e.stopPropagation();
  const r=REP[+a.dataset.r];if(r)openLightbox(r.im,+a.dataset.k,`صور البلاغ رقم ${r.i}`);
},true);
// صور المصايد تُفتح داخل نفس عارض الصور المستخدم للبلاغات.
document.addEventListener('click',e=>{
  const a=e.target.closest&&e.target.closest('a.trap-img');
  if(!a||e.button||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
  e.preventDefault();e.stopPropagation();
  if(a.dataset.url)openLightbox([a.dataset.url],0,'صورة مصيدة تصريف مياه الأمطار');
},true);
// أيقونة البلاغ الزجاجية البنفسجية (تُستخدم في الزر وعلى الخريطة)
const REP_GLYPH='<svg viewBox="0 0 24 24" width="55%" height="55%" aria-hidden="true"><path d="M12 4.2v9.2" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/><circle cx="12" cy="19" r="2" fill="#fff"/></svg>';
const repIcon=(r,k)=>L.divIcon({className:'rep-wrap',html:`<div class="rep-ico rep-pin" style="--d:${-(k%13)*.31}s">${REP_GLYPH}</div>`,iconSize:[28,28],iconAnchor:[14,14],popupAnchor:[0,-14]});
function reportPopupHtml(r){
  const links=`<a target="_blank" href="https://www.google.com/maps?q=${r.y},${r.x}">فتح الموقع في خرائط جوجل</a>`+(r.im||[]).map((u,i)=>`<a class="rep-img" data-r="${r.i-1}" data-k="${i}" target="_blank" rel="noopener" href="${esc(u)}">عرض صورة البلاغ${r.im.length>1?' '+(i+1):''}</a>`).join('');
  return `<div class="pt-popup rep-popup"><div class="pt-head"><h2>بلاغ رقم ${r.i}</h2><span class="pill" style="background:${REP_C}">بلاغ</span></div>`+
   ptSec('بيانات البلاغ',[ptRow('التصنيف التخصصي',REPCLS[r.c]),ptRow('تاريخ الإنشاء',r.t),ptRow('القطاع',SEC[r.s].n),ptRow('النطاق المسجّل',r.z),ptRow('الموقع الرئيسي',r.m),ptRow('الموقع الفرعي',r.f),ptRow('الموقع التخصصي',r.k),ptRow('الإحداثيات',`${r.y}, ${r.x}`)])+
   `<div class="pt-links">${links}</div></div>`;
}

// نافذة النقطة الحرجة: كل بيانات النقطة من ملف الإكسيل (data/point-details.json) مجمّعة في أقسام
const esc=v=>String(v).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ptRow=(l,v,tel)=>v?`<div class="pt-row"><span>${l}</span><b>${tel?`<a href="tel:${esc(v)}">${esc(v)}</a>`:esc(v)}</b></div>`:'';
const ptSec=(t,rows)=>rows.join('')?`<div class="pt-sec"><h4>${t}</h4>${rows.join('')}</div>`:'';
function pointPopupHtml(p){
  const d=PD[p.o]||{};
  const links=`<a target="_blank" href="https://www.google.com/maps?q=${p.y},${p.x}">فتح الموقع في خرائط جوجل</a>`+(d['لينك']?`<a target="_blank" href="${esc(d['لينك'])}">رابط الخريطة الأصلي</a>`:'');
  return `<div class="pt-popup"><div class="pt-head"><h2>${p.id}</h2><span class="pill" style="background:${SEV[p.v].c}">${SEV[p.v].n}</span></div>`+
   ptSec('بيانات الموقع',[ptRow('القطاع',SEC[p.s].n),ptRow('البلدية (في الإكسيل)',d['البلدية']),ptRow('الحي',p.d),ptRow('المشكلة',p.p=='-'?'غير محددة':p.p),ptRow('الشارع',d['ARNAME']),ptRow('رقم الشارع',d['MAIN_NO']),ptRow('نوع الشارع',d['STREET_TYPE']),ptRow('الجهة المختصة',d['الجهة_المختصة']),ptRow('نطاق جدول المعدات',({'المنطقة المركزية':'الحرم','جنوب المدينة':'قباء','شرق المدينة':'العوالي','غرب المدينة':'العقيق','شمال المدينة':'أحد'})[d['البلدية']]),ptRow('رقم السجل (OBJECTID)',String(p.o||'')),ptRow('الإحداثيات',`${p.y}, ${p.x}`)])+
   ptSec('المسؤول الأول',[ptRow('الجهة',d['المسؤ_الاول']),ptRow('الاسم',d['الاسم']),ptRow('رقم الهاتف',d['رقم_الهاتف'],1),ptRow('عدد المعدات',d['عدد_المعدات1']),ptRow('أنواع المعدات',d['أنواع_المعدات1']),ptRow('عدد العمال',d['عدد_العمال1'])])+
   ptSec('المسؤول الثاني',[ptRow('الجهة',d['المسؤل_الثانى']),ptRow('الاسم',d['الأسم']),ptRow('رقم الهاتف',d['رقم_الهاتف1'],1),ptRow('عدد المعدات',d['عدد_المعدات2']),ptRow('أنواع المعدات',d['أنواع_المعدات2']),ptRow('عدد العمال',d['عدد_العمال2'])])+
   ptSec('الاستشاري',[ptRow('الجهة',d['الاستشارى']),ptRow('المسؤول',d['المسؤل']),ptRow('رقم التواصل',d['رقم_التواصل'],1),ptRow('المهندس المشرف',d['المهندس_المشرف']),ptRow('هاتف المهندس المشرف',d['الهاتف'],1)])+
   ptSec('المسؤول الثالث',[ptRow('الجهة',d['المسؤل_الثالث']),ptRow('الاسم',d['الاسم1']),ptRow('رقم الهاتف',d['هاتف'],1)])+
   ptSec('مشرف القطاع',[ptRow('الاسم',d['مشرف_القطاع']),ptRow('الجوال',d['جوال'],1)])+
   `<div class="pt-links">${links}</div></div>`;
}

/* ---------- weather + sector risk map ---------- */
const WEATHER={lat:24.47,lon:39.6,range:'hourly',hourly:null,daily:null};
let riskMap=null,riskLayers=[],weatherPoints=[];
function weatherCodeLabel(code){if(code===0)return 'صحو';if([1,2,3].includes(code))return 'غائم جزئيًا';if([45,48].includes(code))return 'ضباب';if([51,53,55,56,57].includes(code))return 'رذاذ';if([61,63,65,66,67,80,81,82].includes(code))return 'أمطار';if([95,96,99].includes(code))return 'عواصف';return '—'}
function weatherIcon(code){return code===0?'☀️':[1,2,3].includes(code)?'⛅':[61,63,65,80,81,82].includes(code)?'🌧️':[95,96,99].includes(code)?'⛈️':'☁️'}
function weatherChartData(range){if(range==='daily'&&!WEATHER.daily)return null;if(range==='hourly'&&!WEATHER.hourly)return null;const d=range==='daily'?WEATHER.daily:WEATHER.hourly;return range==='daily'?{labels:d.time.map(x=>new Date(x).toLocaleDateString('ar-SA',{weekday:'short',day:'numeric'})),temp:d.temperature_2m_max.map((v,i)=>Math.round(v)),rain:d.precipitation_probability_max.map(v=>Math.round(v))}:{labels:d.time.map(x=>new Date(x).toLocaleTimeString('ar-SA',{hour:'numeric'})),temp:d.temperature_2m.map(v=>Math.round(v)),rain:d.precipitation_probability.map(v=>Math.round(v))}}
function renderWeather(){const data=weatherChartData(WEATHER.range);if(!data)return;ch.c5.data.labels=data.labels;ch.c5.data.datasets[0].data=data.temp;ch.c5.data.datasets[1].data=data.rain;ch.c5.update();const i=0,cur=data.temp[i],rain=data.rain[i];$('weatherSummary').innerHTML=`<span class="weather-now">${weatherIcon(WEATHER.hourly?.weather_code?.[0]??0)} ${weatherCodeLabel(WEATHER.hourly?.weather_code?.[0]??0)}</span><b>${cur}°م</b><span>احتمال الهطول ${rain}%</span>`;const strip=$('weatherStrip');if(strip){const n=WEATHER.range==='daily'?7:8;strip.innerHTML=data.labels.slice(0,n).map((x,k)=>`<div class="weather-hour" title="${weatherCodeLabel(WEATHER.range==='daily'?WEATHER.daily.weather_code[k]:WEATHER.hourly.weather_code[k])}"><span class="wh-time">${x}</span><span class="wh-icon">${weatherIcon(WEATHER.range==='daily'?WEATHER.daily.weather_code[k]:WEATHER.hourly.weather_code[k])}</span><b class="wh-temp">${data.temp[k]}°</b><span class="wh-rain">${data.rain[k]}% هطول</span></div>`).join('')}$('weatherSource').textContent=`المصدر: Open‑Meteo · ${WEATHER.range==='hourly'?'توقعات كل ساعة':'توقعات يومية'} · آخر تحديث ${new Date().toLocaleTimeString('ar-SA',{hour:'2-digit',minute:'2-digit'})}`}
/* مصدر واحد (Open-Meteo): طلب واحد لكل المواقع + إعادة محاولة + نسخة محفوظة عند الانقطاع */
const WX_KEY='wx-cache-v2',WX_POINTS=[['شمال المدينة',24.62,39.60],['غرب المدينة',24.47,39.45],['وسط المدينة',24.47,39.60],['شرق المدينة',24.47,39.75],['جنوب المدينة',24.32,39.60]];
let wxBusy=false;
const wxSleep=ms=>new Promise(r=>setTimeout(r,ms));
async function fetchWx(){
  const u='https://api.open-meteo.com/v1/forecast?latitude='+WX_POINTS.map(x=>x[1]).join(',')+'&longitude='+WX_POINTS.map(x=>x[2]).join(',')+'&timezone=Asia%2FRiyadh&forecast_days=7&current=temperature_2m,precipitation&hourly=temperature_2m,precipitation_probability,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code';
  let lastErr;
  for(let a=0;a<3;a++){
    const ctl=new AbortController(),tm=setTimeout(()=>ctl.abort(),15000);
    try{
      const r=await fetch(u,{signal:ctl.signal,cache:'no-store'});
      if(!r.ok){let why='';try{why=(await r.json()).reason||''}catch(_){}const e=new Error('HTTP '+r.status+(why?' - '+why:''));e.status=r.status;throw e}
      const j=await r.json(),arr=Array.isArray(j)?j:[j];
      if(arr.length!==WX_POINTS.length||!arr.every(o=>o&&o.current&&o.hourly&&o.daily))throw new Error('استجابة غير مكتملة من الخدمة');
      try{localStorage.setItem(WX_KEY,JSON.stringify({t:Date.now(),arr}))}catch(_){}
      return {arr,cached:false};
    }catch(e){lastErr=e;if(e.status===400)break;await wxSleep(1500*(a+1))}
    finally{clearTimeout(tm)}
  }
  try{const c=JSON.parse(localStorage.getItem(WX_KEY)||'null');if(c&&Array.isArray(c.arr)&&c.arr.length===WX_POINTS.length)return {arr:c.arr,cached:true,t:c.t,err:lastErr}}catch(_){}
  throw lastErr||new Error('تعذر جلب البيانات');
}
function applyWx(res){
  const c=res.arr[2];            // وسط المدينة = موقع WEATHER
  const t0=(c.current.time||'').slice(0,13),i0=Math.max(0,c.hourly.time.findIndex(t=>t.slice(0,13)>=t0)),s=a=>a.slice(i0,i0+48);
  WEATHER.hourly={time:s(c.hourly.time),temperature_2m:s(c.hourly.temperature_2m),precipitation_probability:s(c.hourly.precipitation_probability),weather_code:s(c.hourly.weather_code)};
  WEATHER.daily=c.daily;
  renderWeather();
  if(res.cached){const el=$('weatherSource');if(el)el.textContent+=` · ⚠ الخدمة لا تستجيب حاليًا، المعروض آخر قراءة محفوظة (${new Date(res.t).toLocaleString('ar-SA',{hour:'2-digit',minute:'2-digit',day:'numeric',month:'short'})})`}
  weatherPoints.forEach(o=>{try{o.layer.remove()}catch(_){}});weatherPoints=[];
  if(riskMap){weatherPoints=res.arr.map((o,k)=>({label:WX_POINTS[k][0],lat:WX_POINTS[k][1],lon:WX_POINTS[k][2],temp:Math.round(o.current.temperature_2m),rain:Number(o.current.precipitation||0)})).map(o=>({...o,layer:L.circleMarker([o.lat,o.lon],{radius:10}).addTo(riskMap)}));updateWeatherPoints()}
}
async function loadWeatherAll(){
  if(wxBusy)return;wxBusy=true;
  try{applyWx(await fetchWx())}
  catch(e){console.error('weather',e);const el=$('weatherSummary');if(el&&!WEATHER.hourly)el.innerHTML=`<span class="weather-status">تعذر جلب بيانات الطقس (${(e&&e.message)||'خطأ غير معروف'}). ستتم إعادة المحاولة تلقائيًا.</span>`}
  finally{wxBusy=false}
}
function loadWeather(){return loadWeatherAll()}
function loadWeatherMap(){return Promise.resolve()}
document.querySelectorAll('.weather-tab').forEach(b=>b.onclick=()=>{document.querySelectorAll('.weather-tab').forEach(x=>x.classList.toggle('active',x===b));WEATHER.range=b.dataset.range;renderWeather()});
function riskColour(v){return v>=60?'#ff2d55':v>=30?'#ffc400':'#2ee59d'}
function rainColour(mm){return mm>=10?'#ef233c':mm>=3?'#ffc400':'#2ee59d'}
function boundaryColour(mm,pct,hasRain){return hasRain?(mm>=10?'#ef233c':mm>=3?'#ffc400':'#2ee59d'):(pct>=60?'#ef233c':pct>=30?'#ffc400':'#2ee59d')}
function updateWeatherPoints(){weatherPoints.forEach(o=>{const mm=Number(o.rain||0),c=rainColour(mm);o.layer.setStyle({fillColor:c,color:'#fff',fillOpacity:.84,weight:2});o.layer.setRadius(Math.max(8,Math.min(18,8+mm*1.6)));o.layer.bindTooltip(`<span class="weather-point-tip">${o.label}<br>الحرارة: ${o.temp}°م<br>الهطول: ${mm} مم</span>`,{sticky:true,permanent:false});o.layer.bindPopup(`<div class="risk-popup"><h4>${o.label}</h4><b style="color:${c}">${mm} مم</b><small>كمية المطر المتوقعة</small><small>درجة الحرارة ${o.temp}°م</small></div>`)});if(riskMap&&riskLayers.length){riskLayers.forEach((l,i)=>{const secIndex=l.idx??i,center=l.getBounds().getCenter();let nearest=weatherPoints.reduce((best,o)=>{const d=center.distanceTo([o.lat,o.lon]);return !best||d<best.d?{o,d}:best},null);const hasRain=Boolean(nearest);const mm=hasRain?Number(nearest.o.rain||0):0;const temp=hasRain?nearest.o.temp:'—';const base=P.filter(x=>x.s===secIndex);const pct=base.length?base.filter(x=>x.v===0).length/base.length*100:0;const c=boundaryColour(mm,pct,hasRain);l.setStyle({color:SEC[secIndex].c,fillColor:c,fillOpacity:selSec.has(secIndex)?.34:.20,weight:selSec.has(secIndex)?3:2});l.bindTooltip(`<span class="risk-tooltip"><strong>${SEC[secIndex].n}</strong><br>كمية المطر: ${hasRain?mm+' مم':'غير متاحة'}<br>درجة الحرارة: ${temp}${hasRain?'°م':''}</span>`,{sticky:true})})}}
function updateRiskMap(){if(!riskMap)return;const values=SEC.map((_,s)=>{const a=P.filter(p=>p.s===s);return {hi:a.filter(p=>p.v===0).length,total:a.length,pct:a.length?Math.round(a.filter(p=>p.v===0).length/a.length*100):0}});riskLayers.forEach((l,i)=>{const v=values[i];l.setStyle({color:SEC[i].c,fillColor:'#fff',fillOpacity:selSec.has(i)?.08:.03,weight:selSec.has(i)?2.4:1.2});l.bindTooltip(`<span class="risk-tooltip">${SEC[i].n}</span>`,{sticky:true})});updateWeatherPoints()}
function addBoundaryKey(){const key=L.control({position:'bottomright'});key.onAdd=()=>{const d=L.DomUtil.create('div','boundary-key');d.innerHTML='<strong>مستويات الخطورة (كمية الأمطار)</strong><span><i style="background:#2ee59d"></i> منخفض</span><span><i style="background:#ffc400"></i> متوسط</span><span><i style="background:#ef233c"></i> عالٍ</span><small>عند غياب القراءة يعتمد اللون على مستوى الخطورة</small>';L.DomEvent.disableClickPropagation(d);return d};key.addTo(riskMap)}
function initRiskMap(){const el=$('riskMap');if(!el)return;riskMap=L.map(el,{zoomControl:false,attributionControl:true,scrollWheelZoom:true,dragging:true});L.control.zoom({position:'bottomleft'}).addTo(riskMap);L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:17,attribution:'© OpenStreetMap'}).addTo(riskMap);riskLayers=D.mun.features.map(f=>{const l=L.geoJSON(f);l.idx=SEC.findIndex(s=>s.n===f.properties.n);l.addTo(riskMap);return l});const all=L.featureGroup(riskLayers);riskMap.fitBounds(all.getBounds(),{padding:[18,18]});addBoundaryKey();updateRiskMap();setTimeout(()=>riskMap.invalidateSize(),250)}
initRiskMap();loadWeatherAll();setInterval(loadWeatherAll,15*60*1000);window.addEventListener('online',loadWeatherAll);

/* ---------- update ---------- */
function renderEqPanel(){
  const h=$('eqTable').closest('.panel')?.querySelector('h3');
  if(tunnelMode){
    if(h)h.textContent='بيانات الأنفاق';
    const items=tunnelDetails.map((d,i)=>{const f=D.tunnels.features.find(x=>x.properties._id===i+1);return {...d,code:f?tunnelCode(f):''}});
    if(tunnelCompanyMode)renderTunnelEquipment(items,tunnelCompanyMode);
    else renderTunnels(items,selTunnel,{onSelect:i=>selectTunnel(i,false),onBack:()=>{selTunnel=null;styleTunnels();update(true)}});
  }else{
    if(h)h.textContent=getCompany()==='الكل'?'معدات الطوارئ':`معدات الطوارئ – ${getCompany()}`;
    renderEquipment(selSec,()=>update(false));
  }
}
function update(fit){
  const F=(tunnelMode||repOnly||hydroOnly)?[]:P.filter(vis);
  const displayF=F.concat((tunnelMode||repOnly||hydroOnly)?[]:fieldSeverityPoints.filter(p=>selCo.size!==1||p.contractor===CO[[...selCo][0]].eq));
  renderControls();
  renderSeasonIndicators();
  renderTunnelCard();
  renderSeverityBar(F);
  const hi=displayF.filter(p=>p.v==0).length;
  countTo($('k1'),'k1',displayF.length);countTo($('k2'),'k2',hi);countTo($('k3'),'k3',displayF.length?Math.round(hi/displayF.length*100):0,'%');
  // map
  secLayers.forEach(l=>l.setStyle({opacity:(tunnelMode||hydroOnly)?0:(selSec.has(l.idx)?1:.15),fillOpacity:(tunnelMode||hydroOnly)?0:(selSec.has(l.idx)?.16:0)}));
  ptLayer.clearLayers();propLayer.clearLayers();syncPropLayer();reportLayer.clearLayers();
  if(hydroOnly){
    layerSync=true;try{[roads,tunnels,lbl,ptLayer,propLayer,reportLayer,...secLayers].forEach(l=>{if(map.hasLayer(l))map.removeLayer(l)});if(!map.hasLayer(wadiNetwork))wadiNetwork.addTo(map);if(!map.hasLayer(rainTraps))rainTraps.addTo(map)}finally{layerSync=false}
  }else if(tunnelMode){
    [roads,rainTraps,wadiNetwork,lbl].forEach(l=>{if(map.hasLayer(l))map.removeLayer(l)});
    if(!map.hasLayer(tunnels))tunnels.addTo(map);
    const b=tunnels.getBounds();if(fit&&b.isValid())map.fitBounds(b,{padding:[40,40],maxZoom:15});
  }else if(repOnly){ // البلاغات فقط: فصل الأنفاق والطرق والأودية والمصائد (دون المساس بحالة «إيقاف تلقائي» المحفوظة)
    layerSync=true;try{[tunnels,roads,wadiNetwork,rainTraps].forEach(l=>{if(map.hasLayer(l))map.removeLayer(l)})}finally{layerSync=false}
  }else{
    if(map.hasLayer(tunnels))map.removeLayer(tunnels);
    if(!map.hasLayer(roads))roads.addTo(map);if(!map.hasLayer(wadiNetwork))wadiNetwork.addTo(map);
    if(!roadMode&&!rainTrapsAutoOff&&!map.hasLayer(rainTraps))rainTraps.addTo(map);
  }
  const PF=(showProp&&!repOnly&&!hydroOnly)?PR.filter(p=>selEq.has(p.s)):[];countTo($('k4'),'k4',PF.length);
  if(!tunnelMode)PF.forEach(p=>{
    const sp=p.sup;let line;
    L.marker([p.y,p.x],{zIndexOffset:1000,icon:L.divIcon({className:'',html:'<div class="eq">🚛</div>',iconSize:[34,34],iconAnchor:[17,17]})})
     .bindPopup(`<div dir="rtl" style="min-width:250px;line-height:1.8"><div style="font-size:16px"><b>${p.id}</b> <span class="pill" style="background:${PROP.c};color:#fff">مقترح</span></div><b>${PROP.n}</b>${siteCounts(p.id)}<hr style="border:0;border-top:1px solid #8884;margin:8px 0">القطاع: <b>${SEC[p.s].n}</b><br>${sp?`الأقرب للمساندة: <b>${sp.q.id}</b> – ${SEC[sp.q.s].n} (${sp.d.toFixed(1)} كم)<br>`:''}الإحداثيات: <span dir="ltr">${p.y}, ${p.x}</span><br><a target="_blank" href="https://www.google.com/maps?q=${p.y},${p.x}">فتح الموقع في خرائط جوجل</a></div>`,{maxWidth:320})
     .on('popupopen',()=>{if(sp)line=L.polyline([[p.y,p.x],[sp.q.y,sp.q.x]],{color:PROP.c,weight:4,dashArray:'9 7'}).addTo(map)})
     .on('popupclose',()=>{if(line)map.removeLayer(line)}).addTo(propLayer)});
  // البلاغات: لا تظهر إلا بعد الضغط على زر «البلاغات» (وتتبع القطاعات المحددة)
  const RF=(showReports&&!tunnelMode&&!hydroOnly)?REP.filter(repVis):[];
  RF.forEach((r,k)=>L.marker([r.y,r.x],{icon:repIcon(r,k),zIndexOffset:600,title:`بلاغ ${r.i}`,riseOnHover:true}).bindPopup(()=>reportPopupHtml(r),{maxWidth:480,minWidth:380,autoPan:true}).addTo(reportLayer));
  syncReportLayer(showReports&&!tunnelMode&&!hydroOnly);
  F.forEach(p=>{
    const m=L.circleMarker([p.y,p.x],{renderer:cv,radius:p.v==0?7:6,color:'#fff',weight:1.2,fillColor:SEV[p.v].c,fillOpacity:.95});
    m.bindPopup(()=>pointPopupHtml(p),{maxWidth:560,minWidth:400,autoPan:true});
    m.on('click',closeSupportLayers);
    ptLayer.addLayer(m);});
  if(!tunnelMode&&!repOnly&&!hydroOnly)syncRainTraps();
  const FB=F.concat(PF,RF);
  if(fit&&FB.length)map.fitBounds(L.latLngBounds(FB.map(p=>[p.y,p.x])),{padding:[40,40],maxZoom:14});
  // charts
  if(tunnelMode){ // وضع الأنفاق: يظهر المستوى العالي (الأحمر) فقط؛ العدد = كل الأنفاق أو النفق المختار
    ch.c1.data.labels=[SEV[0].n];ch.c1.data.datasets[0].data=[selTunnel!=null?1:D.tunnels.features.length];ch.c1.options.plugins.proDonut.shares=[100];
  }else if(hydroOnly){
    ch.c1.data.labels=['مصائد تصريف مياه الأمطار'];
    ch.c1.data.datasets[0].data=[D.rainTraps.features.length];
    ch.c1.options.plugins.proDonut.shares=[100];
  }else{
    // أثناء وضع البلاغات تبقى لوحة نسبة الخطورة مرتبطة بالبيانات ولا تختفي مع إخفاء النقاط.
    const chartF=repOnly?P.filter(p=>selSec.has(p.s)&&selMat[p.v].has(p.s)&&selCat.has(p.c)&&(coOf(p)<0||selCo.has(coOf(p)))&&(!roadMode||nearAxialRoad(p))):displayF;
    ch.c1.data.labels=SEV.map(s=>s.n);ch.c1.data.datasets[0].data=cnt(chartF,p=>p.v,3);
  }
  {const o=ch.c1.options.plugins.proDonut;o.selectedIndex=(!tunnelMode&&!hydroOnly&&selSev.size===1)?[...selSev][0]:null;o.title=tunnelMode?'إجمالي الأنفاق':hydroOnly?'إجمالي المصايد':'إجمالي النقاط'} // يتحول الرسم إلى إجمالي المصايد في وضع الأودية والمصايد
  if(!tunnelMode&&!hydroOnly){ // نسبة كل مستوى من كل النقاط (بدون تأثير فلتر المستوى) لتبقى النسبة ذات معنى عند عزل مستوى واحد
    const allSev=[0,0,0];displayF.forEach(p=>{if(p.s==null|| (selSec.has(p.s)&&selMat[p.v].has(p.s)&&selCat.has(p.c)&&(!roadMode||nearAxialRoad(p))))allSev[p.v]++});
    const tt=allSev[0]+allSev[1]+allSev[2];ch.c1.options.plugins.proDonut.shares=allSev.map(n=>tt?Math.round(n/tt*100):0);
  }
  renderEqPanel();
  // مستويات البلاغات بالترتيب المطلوب: بلاغ جاري (أزرق، على اليمين)، بلاغ مفتوح، بلاغ مغلق.
  const semanticStatusCounts=reportStatusCounts();
  const statusCounts=REPORT_STATUS_ORDER.map(i=>semanticStatusCounts[i]);
  ch.c3.data.datasets[0].data=statusCounts;
  { const o=ch.c3.options.plugins.proDonut;o.selectedIndex=null;o.base=statusCounts.reduce((t,n)=>t+n,0);o.title='إجمالي البلاغات'; }
  Object.values(ch).forEach(c=>c.update());
  updateRiskMap();
  if($('insight') && !$('insight').querySelector('.detail-grid') && !insightFilter)setInsight('تفاصيل البيانات المرتبطة',F);
}
update(true);
setTimeout(()=>document.body.classList.remove('boot'),2400);

/* ---------- النقاط الميدانية الواردة: مسودة ثم مراجعة واعتماد ---------- */
const fieldLayer = L.layerGroup().addTo(map);
const fieldPendingLayer = L.layerGroup().addTo(map);
let fieldPoints = [];
let fieldInitialized = false;
const FIELD_SEVERITY = { high: { label: 'عالية الخطورة', color: '#ff4d7d' }, medium: { label: 'متوسطة الخطورة', color: '#b58cff' }, low: { label: 'منخفضة الخطورة', color: '#43d9c3' } };
const fieldEsc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const fieldStatus = p => p.status === 'approved' ? 'approved' : p.status === 'rejected' ? 'rejected' : 'pending'; // أي حالة أخرى (مثل new القديمة) تُعامل كمعلّقة بانتظار الاعتماد، ولا تظهر على الخريطة ولا تدخل في عدّاد النقاط الحرجة
const PHOTO_PHASES = { before: 'قبل الحالة', during: 'أثناء الحالة', after: 'بعد الحالة', unspecified: 'صورة مرفقة' };
function photoRecord(photo) { return typeof photo === 'string' ? { src: photo, phase: 'unspecified', phaseLabel: 'صورة مرفقة' } : (photo || {}); }
function photoHostedUrl(photo) {
  try {
    const url = new URL(String(photo?.imgbbUrl || ''));
    return url.protocol === 'https:' && (url.hostname === 'ibb.co' || url.hostname.endsWith('.ibb.co')) ? url.href : '';
  } catch { return ''; }
}
function photoMeta(photo) {
  const p = photoRecord(photo);
  const time = p.capturedAt ? new Date(p.capturedAt).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) : 'وقت غير متاح';
  const coords = Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng)) ? `${Number(p.lat).toFixed(6)}، ${Number(p.lng).toFixed(6)}` : 'إحداثيات غير متاحة';
  return `<small>${fieldEsc(p.phaseLabel || PHOTO_PHASES[p.phase] || 'صورة مرفقة')} · ${fieldEsc(time)} · ${fieldEsc(coords)}</small>`;
}
const fieldPhotoMarkup = (photos, id) => (Array.isArray(photos) && photos.length) ? `<div class="field-photo-groups">${photos.map((photo, i) => { const p = photoRecord(photo); return `<button type="button" class="field-photo" data-field-photo-id="${fieldEsc(id)}" data-field-photo-index="${i}"><img src="${fieldEsc(p.src)}" alt="${fieldEsc(p.phaseLabel || PHOTO_PHASES[p.phase] || 'صورة التقرير')} ${i + 1}"><span>${fieldEsc(p.phaseLabel || PHOTO_PHASES[p.phase] || 'صورة مرفقة')}</span>${photoMeta(p)}</button>`; }).join('')}</div>` : '<div class="field-no-photos">لا توجد صور مرفقة</div>';
function assignmentMarkup(assignment) {
  if (!assignment) return '';
  const team = assignment.team || {};
  const rows = Object.entries(team).map(([section, data]) => `<div class="field-assignment-block"><strong>${fieldEsc(section.replaceAll('_', ' '))}</strong>${Object.entries(data || {}).map(([key, value]) => `<div><span>${fieldEsc(key.replaceAll('_', ' '))}</span><b>${fieldEsc(value)}</b></div>`).join('')}</div>`).join('');
  return `<div class="pt-sec field-assignment"><h4>التوزيع التلقائي</h4><div class="pt-row"><span>المشكلة</span><b>${fieldEsc(assignment.problem || 'تصريف مياه الأمطار والسيول')}</b></div><div class="pt-row"><span>أقرب طريق محوري</span><b>${fieldEsc(assignment.nearestRoadName || 'غير محدد')}، ${assignment.distanceMeters ?? '—'} م</b></div>${rows}</div>`;
}
function reportValue(value) { return fieldEsc(value || '—'); }
function openFieldReport(id) {
  const p = fieldPoints.find((item) => item.id === id); if (!p) return;
  const photos = (Array.isArray(p.photos) ? p.photos : []).map(photoRecord).filter((photo) => photo.src);
  const date = p.createdAt ? new Date(p.createdAt).toLocaleString('ar-SA', { dateStyle: 'full', timeStyle: 'short' }) : '—';
  const photoHtml = photos.length ? photos.map((photo) => { const hosted = photoHostedUrl(photo); return `<figure><img src="${fieldEsc(photo.src)}" alt="${fieldEsc(photo.phaseLabel || 'صورة التقرير')}"><figcaption><b>${fieldEsc(photo.phaseLabel || 'صورة مرفقة')}</b><br>${fieldEsc(photo.capturedAt ? new Date(photo.capturedAt).toLocaleString('ar-SA') : 'وقت غير متاح')}<br>${photo.lat != null && photo.lng != null ? `${Number(photo.lat).toFixed(6)}، ${Number(photo.lng).toFixed(6)}` : 'إحداثيات غير متاحة'}${hosted ? `<br><a target="_blank" rel="noopener noreferrer" href="${fieldEsc(hosted)}">فتح نسخة ImgBB</a>` : ''}</figcaption></figure>`; }).join('') : '<p class="report-empty">لا توجد صور مرفقة</p>';
  let modal = document.querySelector('#fieldReportModal');
  if (!modal) { modal = document.createElement('div'); modal.id = 'fieldReportModal'; modal.className = 'field-report-modal'; document.body.appendChild(modal); }
  modal.innerHTML = `<div class="field-report-toolbar"><strong>معاينة تقرير الحالة المطرية</strong><div><button type="button" class="field-report-print">طباعة / حفظ PDF</button><button type="button" class="field-report-close" aria-label="إغلاق">إغلاق</button></div></div><article class="field-report-paper"><header><img src="${location.origin}/img/logo.png" alt="شعار الأمانة"><div><h1>تقرير الحالة المطرية</h1><p>لوحة متابعة النقاط الحرجة - أمانة منطقة المدينة المنورة</p></div></header><div class="report-meta"><div><span>رقم التقرير</span><b>${reportValue(p.id)}</b></div><div><span>تاريخ ووقت الإرسال</span><b>${fieldEsc(date)}</b></div><div><span>اسم المراقب</span><b>${reportValue(p.monitorName)}</b></div><div><span>المقاول المباشر</span><b>${reportValue(p.contractor)}</b></div><div><span>عدد المعدات</span><b>${reportValue(p.equipmentCount)}</b></div><div><span>مستوى الخطورة</span><b>${fieldEsc((FIELD_SEVERITY[p.severity] || {}).label || '—')}</b></div><div><span>إحداثيات الموقع</span><b>${Number(p.lat).toFixed(6)}، ${Number(p.lng).toFixed(6)}</b></div></div><section><h2>أنواع المعدات</h2><div class="report-text">${reportValue(p.equipmentTypes)}</div></section><section><h2>وصف الحالة</h2><div class="report-text">${reportValue(p.description)}</div></section><section><h2>التحديات</h2><div class="report-text">${reportValue(p.challenges)}</div></section><section><h2>الدروس المستفادة</h2><div class="report-text">${reportValue(p.lessonsLearned)}</div></section><section><h2>صور التقرير والبيانات الميدانية</h2><div class="report-photos">${photoHtml}</div></section><footer>تم إنشاء هذا التقرير من نظام متابعة الحالة المطرية.</footer></article>`;
  modal.hidden = false;
  document.body.classList.add('field-report-open');
  modal.querySelector('.field-report-close').addEventListener('click', closeFieldReport, { once: true });
  modal.querySelector('.field-report-print').addEventListener('click', () => window.print(), { once: true });
}
function closeFieldReport() {
  const modal = document.querySelector('#fieldReportModal');
  if (modal) modal.hidden = true;
  document.body.classList.remove('field-report-open');
}
function fieldPopupHtml(p) {
  const sev = FIELD_SEVERITY[p.severity] || FIELD_SEVERITY.medium;
  const date = p.createdAt ? new Date(p.createdAt).toLocaleString('ar-SA', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
  const hasPhotos = Array.isArray(p.photos) && p.photos.length > 0;
  const imgbbAction = '';
  const deleteAction = fieldStatus(p) === 'approved' ? `<button type="button" class="field-popup-delete" data-field-popup-delete="${fieldEsc(p.id)}">حذف النقطة المعتمدة</button>` : '';
  return `<div class="pt-popup field-popup"><div class="pt-head"><h2>${fieldEsc(p.id || 'نقطة ميدانية')}</h2><span class="pill" style="background:${sev.color}">${fieldStatus(p) === 'pending' ? 'بانتظار الاعتماد' : sev.label}</span></div>` +
    `<div class="pt-sec"><h4>تفاصيل الإضافة</h4><div class="pt-row"><span>اسم المراقب</span><b>${fieldEsc(p.monitorName || '—')}</b></div>${p.phone ? `<div class="pt-row"><span>رقم التواصل</span><b><a href="tel:${fieldEsc(p.phone)}">${fieldEsc(p.phone)}</a></b></div>` : ''}<div class="pt-row"><span>المقاول المباشر</span><b>${reportValue(p.contractor)}</b></div><div class="pt-row"><span>عدد المعدات</span><b>${reportValue(p.equipmentCount)}</b></div><div class="pt-row"><span>أنواع المعدات</span><b>${reportValue(p.equipmentTypes)}</b></div><div class="pt-row"><span>وقت الإضافة</span><b>${fieldEsc(date)}</b></div><div class="pt-row"><span>الوصف</span><b class="field-description">${fieldEsc(p.description || '—')}</b></div><div class="pt-row"><span>التحديات</span><b class="field-description">${reportValue(p.challenges)}</b></div><div class="pt-row"><span>الدروس المستفادة</span><b class="field-description">${reportValue(p.lessonsLearned)}</b></div><div class="pt-row"><span>الإحداثيات</span><b>${Number(p.lat).toFixed(6)}, ${Number(p.lng).toFixed(6)}</b></div></div>` + assignmentMarkup(p.autoAssignment) + `<div class="pt-sec field-photo-section"><h4>صور تقرير الحالة المطرية</h4>${fieldPhotoMarkup(p.photos, p.id)}</div>` + `<div class="pt-links"><button type="button" class="field-report-btn" data-field-report="${fieldEsc(p.id)}">إنشاء التقرير</button><a target="_blank" rel="noopener" href="https://www.google.com/maps?q=${p.lat},${p.lng}">فتح الموقع في خرائط جوجل</a>${imgbbAction}${deleteAction}</div></div>`;
}
  let audioContext;
  let audioUnlocked = false;
  let queuedFieldAlarm = false;
  // ملف صوت تحذيري حقيقي (صافرة طالعة نازلة ×3) — تشغيله عبر <audio> يعمل حتى
  // لو التاب مش نشط، عكس WebAudio اللي بيعلّق في الخلفية. يُفتح الصوت بأول تفاعل.
  const alarmAudio = new Audio('audio/alarm.wav');
  alarmAudio.preload = 'auto';
  function playSirenFallback() {
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') return audioContext.resume().then(() => playSirenFallback());
      const now = audioContext.currentTime;
      [0, .55, 1.1].forEach((offset) => {
        const osc = audioContext.createOscillator(), gain = audioContext.createGain();
        osc.type = 'sawtooth';
        const t0 = now + offset, t1 = t0 + .22, t2 = t0 + .44;
        osc.frequency.setValueAtTime(620, t0);
        osc.frequency.exponentialRampToValueAtTime(1180, t1);
        osc.frequency.exponentialRampToValueAtTime(620, t2);
        gain.gain.setValueAtTime(.0001, t0);
        gain.gain.exponentialRampToValueAtTime(.16, t0 + .04);
        gain.gain.setValueAtTime(.16, t0 + .36);
        gain.gain.exponentialRampToValueAtTime(.0001, t2);
        osc.connect(gain).connect(audioContext.destination);
        osc.start(t0); osc.stop(t2 + .02);
      });
    } catch (error) { console.warn('field alarm unavailable', error); }
  }
  function playFieldAlarm(force = false) {
    if (!force && !audioUnlocked) { queuedFieldAlarm = true; return; }
    queuedFieldAlarm = false;
    try {
      alarmAudio.currentTime = 0;
      const played = alarmAudio.play();
      if (played && played.catch) played.catch(() => playSirenFallback());
    } catch (error) { playSirenFallback(); }
  }
  // إشعار نظام (يظهر فوق التطبيقات حتى لو المستخدم في تاب تاني في كروم)
  function showSystemNotification(p) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const isPending = fieldStatus(p) === 'pending';
      const n = new Notification('نقطة ميدانية جديدة', {
        body: `${p.monitorName || 'مراقب ميداني'} — ${isPending ? 'بانتظار اعتمادك' : 'تمت إضافتها'} (${p.id || ''})`,
        tag: 'field-point-' + (p.id || Date.now()),
        requireInteraction: true
      });
      n.onclick = () => { window.focus(); n.close(); };
    } catch (error) { console.warn('system notification unavailable', error); }
  }
  function requestNotificationPermission() {
    try {
      if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    } catch (error) { /* ignore */ }
  }
  document.addEventListener('pointerdown', () => {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    audioUnlocked = true;
    requestNotificationPermission();
    // تجهيز ملف الصوت (تحميل مسبق) حتى يعمل فورًا عند أي تنبيه لاحق
    alarmAudio.load();
    if (audioContext.state === 'suspended') audioContext.resume().then(() => { if (queuedFieldAlarm) playFieldAlarm(true); });
    else if (queuedFieldAlarm) playFieldAlarm(true);
  }, { once: false });
  // لما المستخدم يرجع للتاب: شغّل أي تنبيه اتحفظ أثناء غيابه
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && queuedFieldAlarm) playFieldAlarm(true);
  });
  // عامل خلفي (Worker) يستطلع الخادم حتى لو التاب مش نشط — أهم جزء لشغل التنبيه
  // وانت شغال في تاب تاني. عند اكتشاف نقطة جديدة: صوت + إشعار نظام + إشعار صفحة.
  let alarmWorker = null;
  try {
    alarmWorker = new Worker('js/alarm-worker.js');
    alarmWorker.onmessage = (e) => {
      const msg = e.data || {};
      if (msg.type !== 'new-points' || !Array.isArray(msg.points) || !msg.points.length) return;
      msg.points.forEach((p) => { showFieldNotice(p); showSystemNotification(p); });
      loadFieldPoints();
    };
    const seedIds = JSON.parse(localStorage.getItem('criticalmap-seen-field-points') || '[]');
    alarmWorker.postMessage({ type: 'seed', ids: seedIds });
    alarmWorker.postMessage({ type: 'start', base: (window.CRITICAL_API_BASE || '').replace(/\/$/, ''), intervalMs: 10000 });
  } catch (error) { console.warn('background alarm worker unavailable', error); }
  // زر «تفعيل التنبيه»: يشغّل الصوت التحذيري فورًا + يطلب إذن إشعارات النظام،
  // عشان التنبيه يوصل حتى لو المستخدم شغال في تاب تاني في كروم.
  const alarmBtn = $('alarmEnableBtn');
  function refreshAlarmBtn() {
    if (!alarmBtn) return;
    const granted = ('Notification' in window) && Notification.permission === 'granted';
    const active = audioUnlocked && granted;
    alarmBtn.classList.toggle('is-enabled', active);
    alarmBtn.setAttribute('aria-pressed', String(active));
    alarmBtn.setAttribute('aria-label', active ? 'التنبيه الصوتي وإشعارات النظام مفعّلة' : 'تفعيل التنبيه الصوتي وإشعارات النظام');
    alarmBtn.title = (audioUnlocked && granted)
      ? 'التنبيه الصوتي وإشعارات النظام مفعّلة — ستصلك تنبيهات النقاط الجديدة حتى في تاب آخر'
      : 'اضغط لتفعيل التنبيه الصوتي وإشعارات النظام حتى لو كنت في تاب آخر';
  }
  alarmBtn?.addEventListener('click', async () => {
    audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
    audioUnlocked = true;
    try { await audioContext.resume(); } catch (e) { /* ignore */ }
    alarmAudio.load();
    try { alarmAudio.currentTime = 0; await alarmAudio.play(); } catch (e) { playSirenFallback(); }
    try {
      if ('Notification' in window && Notification.permission === 'default') await Notification.requestPermission();
    } catch (e) { /* ignore */ }
    refreshAlarmBtn();
  });
  refreshAlarmBtn();
  if ('Notification' in window && Notification.permission === 'granted') {
    // إذن الإشعارات موجود من قبل — فعّل الصوت عند أول تفاعل (pointerdown أعلاه) وحدّث الزر
    document.addEventListener('pointerdown', refreshAlarmBtn, { once: true });
  }
function showFieldNotice(p) {
  const notice = $('fieldNotice');
  if (!notice) return;
  const isPending = fieldStatus(p) === 'pending';
  notice.innerHTML = `<span class="notice-dot"></span><strong>تقرير حالة مطرية جديد</strong><span>${fieldEsc(p.monitorName || 'مراقب ميداني')}${isPending ? '، بانتظار اعتمادك' : '، تمت إضافته'}</span><button type="button" class="notice-report-btn" data-field-report="${fieldEsc(p.id)}">إنشاء التقرير</button><button type="button" class="notice-close-btn" aria-label="إغلاق">×</button>`;
  notice.classList.add('is-visible');
  notice.querySelector('.notice-close-btn')?.addEventListener('click', () => notice.classList.remove('is-visible'), { once: true });
  clearTimeout(notice._timer); notice._timer = setTimeout(() => notice.classList.remove('is-visible'), 12000);
  playFieldAlarm();
}
function renderFieldPoints(points, newIds = new Set()) {
  fieldLayer.clearLayers(); fieldPendingLayer.clearLayers();
  points.filter(p => fieldStatus(p) === 'approved').forEach((p) => {
    const sev = FIELD_SEVERITY[p.severity] || FIELD_SEVERITY.medium;
    const marker = L.marker([p.lat, p.lng], { zIndexOffset: 1800, riseOnHover: true, icon: L.divIcon({ className: 'field-pin-wrap', html: `<div class="field-pin" style="--field-color:${sev.color}"><span></span></div>`, iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -18] }) });
    marker.bindPopup(() => fieldPopupHtml(p), { maxWidth: 560, minWidth: 340, autoPan: true }).addTo(fieldLayer);
    if (newIds.has(p.id)) setTimeout(() => { const el = marker.getElement(); el?.classList.add('field-new-pulse'); showFieldNotice(p); }, 80);
  });
  points.filter(p => fieldStatus(p) === 'pending').forEach((p) => {
    const marker = L.marker([p.lat, p.lng], { zIndexOffset: 1900, icon: L.divIcon({ className: 'field-pending-wrap', html: `<div class="field-pending-pin"><span>؟</span></div>`, iconSize: [38, 38], iconAnchor: [19, 19] }) });
    marker.bindPopup(() => fieldPopupHtml(p), { maxWidth: 560, minWidth: 340 }).addTo(fieldPendingLayer);
    if (newIds.has(p.id)) setTimeout(() => showFieldNotice(p), 80);
  });
}
function focusFieldPoint(id) {
  const point = fieldPoints.find(p => p.id === id); if (!point) return;
  map.setView([point.lat, point.lng], Math.max(map.getZoom(), 16), { animate: true });
  const targetLayer = fieldStatus(point) === 'pending' ? fieldPendingLayer : fieldLayer;
  targetLayer.eachLayer(layer => { if (Math.abs(layer.getLatLng().lat - point.lat) < 1e-8 && Math.abs(layer.getLatLng().lng - point.lng) < 1e-8) setTimeout(() => layer.openPopup(), 450); });
}
function renderFieldQueue() {
  const pending = fieldPoints.filter(p => fieldStatus(p) === 'pending').sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const count = $('fieldReviewCount'); if (count) { count.textContent = pending.length; count.classList.toggle('has-items', pending.length > 0); }
  const list = $('fieldReviewList'); if (!list) return;
  list.innerHTML = pending.length ? pending.map(p => `<article class="field-review-card" data-field-id="${fieldEsc(p.id)}"><div class="field-review-card-head"><div><strong>${fieldEsc(p.monitorName || 'مراقب')}</strong><small>${fieldEsc(p.id)}، ${new Date(p.createdAt).toLocaleString('ar-SA')}</small></div><span class="field-review-status">بانتظارك</span></div><p>${fieldEsc(p.description || 'بدون وصف')}</p><div class="field-review-meta"><span>المقاول: ${reportValue(p.contractor)}</span><span>صور: ${Array.isArray(p.photos) ? p.photos.length : 0}</span></div><div class="field-review-actions"><button type="button" class="field-report-btn" data-field-report="${fieldEsc(p.id)}">إنشاء التقرير</button><button type="button" class="field-locate-btn" data-id="${fieldEsc(p.id)}">عرض على الخريطة</button><button type="button" class="field-approve-btn" data-id="${fieldEsc(p.id)}">اعتماد وحفظ</button><button type="button" class="field-delete-btn" data-id="${fieldEsc(p.id)}">حذف</button></div></article>`).join('') : '<div class="field-review-empty"><span>✓</span><strong>لا توجد نقاط معلّقة</strong><small>ستظهر هنا أي نقطة يرسلها المراقبون قبل اعتمادها.</small></div>';
}
function toggleFieldReview(force) { const panel = $('fieldReviewPanel'), btn = $('fieldReviewBtn'); if (!panel || !btn) return; const open = force ?? panel.hidden; panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); if (open) renderFieldQueue(); }
let fieldAdminToken = '';
function getFieldAdminToken() {
  if (fieldAdminToken) return fieldAdminToken;
  const entered = window.prompt('أدخل رمز إدارة النقاط الذي أعددته للخادم. لن يُحفظ في المتصفح بعد إغلاق الصفحة.');
  fieldAdminToken = String(entered || '').trim();
  return fieldAdminToken;
}
async function reviewFieldPoint(id, action) {
  const API_BASE = (window.CRITICAL_API_BASE || '').replace(/\/$/, '');
  const token = getFieldAdminToken();
  const card = document.querySelector(`[data-field-id="${CSS.escape(id)}"]`);
  if (!token) return;
  card?.classList.add('is-busy');
  // جرّب طلبًا واحدًا وارجع بالنتيجة أو null لو الاتصال نفسه وقع (Failed to fetch)
  async function tryRequest(url, options) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(url, { ...options, signal: controller.signal });
        const data = await res.json().catch(() => ({}));
        return { ok: res.ok, status: res.status, data };
      } finally { clearTimeout(timer); }
    } catch (error) { return null; }
  }
  const friendlyError = 'تعذر الاتصال بالخادم. تأكد أن خادم النقاط (server.js المحدّث) منشور ويعمل، ثم حاول مرة أخرى.';
  const adminHeaders = { 'X-Admin-Token': token };
  try {
    let result = null;
    if (action === 'approve') {
      result = await tryRequest(`${API_BASE}/api/submissions/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...adminHeaders }, body: JSON.stringify({ status: 'approved' }) });
      if (!result) throw new Error(friendlyError);
      if (result.status === 401) fieldAdminToken = '';
    } else {
      // جرّب طرق الحذف بالترتيب، ولو طريقة وقعت في الاتصال كمّل على اللي بعدها:
      // 1) DELETE  2) POST /delete  3) PUT rejected (رفض = إخفاء نهائي من القائمة)
      let lastResponse = null;
      const attempts = [
        () => tryRequest(`${API_BASE}/api/submissions/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders }),
        () => tryRequest(`${API_BASE}/api/submissions/${encodeURIComponent(id)}/delete`, { method: 'POST', headers: adminHeaders }),
        () => tryRequest(`${API_BASE}/api/submissions/${encodeURIComponent(id)}`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...adminHeaders }, body: JSON.stringify({ status: 'rejected' }) })
      ];
      for (const attempt of attempts) {
        const attemptResult = await attempt();
        if (attemptResult?.ok) { result = attemptResult; break; }
        if (attemptResult) lastResponse = attemptResult;
        if (attemptResult && ![404, 405, 501].includes(attemptResult.status)) { result = attemptResult; break; }
      }
      if (!result) result = lastResponse;
      if (!result) throw new Error(friendlyError);
      if (result.status === 401) fieldAdminToken = '';
    }
    if (!result.ok) throw new Error(result.data?.error || 'تعذر تنفيذ العملية');
    const imgbb = result.data?.imgbb;
    const drive = result.data?.drive;
    if (action === 'approve' && drive && drive.status !== 'saved') alert(`لم يكتمل الحفظ على Google Drive (${drive.saved || 0} من ${drive.total || 0} صورة). استخدم زر إعادة المحاولة.`);
    if (action === 'approve' && imgbb && !['saved', 'no-photos'].includes(imgbb.status)) {
      const imgbbErrors = Array.isArray(imgbb.errors) ? imgbb.errors.map(({ index, error }) => `الصورة ${index}: ${error}`).join('\n') : '';
      if (imgbb.status === 'not-configured') alert('تم اعتماد النقطة، لكن إعداد ImgBB غير موجود على الخادم. الصور ما زالت محفوظة في قاعدة البيانات ويمكن حفظها بعد ضبط IMGBB_API_KEY.');
      else alert(`تم اعتماد النقطة، لكن تعذّر حفظ كل الصور على ImgBB (${imgbb.saved || 0}/${imgbb.total || 0}). استخدم زر إعادة المحاولة بعد التأكد من الاتصال.${imgbbErrors ? `\n${imgbbErrors}` : ''}`);
    }
    await loadFieldPoints(); toggleFieldReview(true);
  } catch (error) { alert(error.message); card?.classList.remove('is-busy'); }
}
$('fieldReviewBtn')?.addEventListener('click', () => toggleFieldReview());
$('fieldReviewClose')?.addEventListener('click', () => toggleFieldReview(false));
$('fieldReviewList')?.addEventListener('click', (event) => { const button = event.target.closest('button[data-id]'); if (!button) return; const id = button.dataset.id; if (button.classList.contains('field-locate-btn')) focusFieldPoint(id); else if (button.classList.contains('field-approve-btn')) reviewFieldPoint(id, 'approve'); else if (button.classList.contains('field-delete-btn') && confirm('حذف النقطة نهائيًا؟')) reviewFieldPoint(id, 'delete'); });
document.addEventListener('click', (event) => { const button = event.target.closest('button[data-field-report]'); if (!button) return; openFieldReport(button.dataset.fieldReport); });
document.addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-field-imgbb-sync]'); if (!button) return;
  const id = button.dataset.fieldImgbbSync;
  const token = getFieldAdminToken(); if (!token) return;
  const API_BASE = (window.CRITICAL_API_BASE || '').replace(/\/$/, '');
  button.disabled = true; button.textContent = 'جاري حفظ الصور…';
  try {
    const response = await fetch(`${API_BASE}/api/submissions/${encodeURIComponent(id)}/imgbb-sync`, { method: 'POST', headers: { 'X-Admin-Token': token } });
    const payload = await response.json().catch(() => ({}));
    if (response.status === 401) fieldAdminToken = '';
    if (!response.ok) throw new Error(payload.error || 'تعذرت إعادة محاولة حفظ الصور');
    const imgbb = payload.imgbb || {};
    if (payload.drive && payload.drive.status !== 'saved') alert(`لم يكتمل الحفظ على Google Drive (${payload.drive.saved || 0} من ${payload.drive.total || 0} صورة). استخدم زر إعادة المحاولة.`);
    const imgbbErrors = Array.isArray(imgbb.errors) ? imgbb.errors.map(({ index, error }) => `الصورة ${index}: ${error}`).join('\n') : '';
    if (imgbb.status === 'saved') alert(`تم حفظ الصور على ImgBB (${imgbb.saved}/${imgbb.total}). وتظل نسخة قاعدة البيانات مستخدمة لعرض الصور في الداشبورد.`);
    else if (imgbb.status === 'partial') alert(`تم حفظ ${imgbb.saved} من ${imgbb.total} صورة على ImgBB. أعد المحاولة لإكمال الصور المتبقية.${imgbbErrors ? `\n${imgbbErrors}` : ''}`);
    else if (imgbb.status === 'not-configured') alert('إعداد ImgBB غير موجود على الخادم؛ الصور ما زالت محفوظة في قاعدة البيانات.');
    else alert(`تعذر حفظ الصور على ImgBB. راجع إعداد المفتاح والاتصال ثم أعد المحاولة.${imgbbErrors ? `\n${imgbbErrors}` : ''}`);
  } catch (error) { alert(error.message || 'تعذرت إعادة مزامنة الصور'); }
  finally { button.disabled = false; button.textContent = 'إعادة محاولة حفظ الصور على ImgBB'; }
});
document.addEventListener('click', (event) => { const button = event.target.closest('button[data-field-popup-delete]'); if (!button) return; const id = button.dataset.fieldPopupDelete; if (confirm('حذف النقطة المعتمدة نهائيًا؟')) reviewFieldPoint(id, 'delete'); });
document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-field-photo-id]'); if (!button) return;
  const point = fieldPoints.find((item) => item.id === button.dataset.fieldPhotoId); if (!point) return;
  const photos = (Array.isArray(point.photos) ? point.photos : []).map(photoRecord).filter((photo) => photo.src);
  const index = Math.max(0, Number(button.dataset.fieldPhotoIndex) || 0);
  openLightbox(photos.map((photo) => photo.src), index, `صور تقرير الحالة المطرية · ${button.dataset.fieldPhotoId}`);
});
async function loadFieldPoints() {
  try {
    const API_BASE = (window.CRITICAL_API_BASE || '').replace(/\/$/, '');
    const response = await fetch(`${API_BASE}/api/submissions`, { cache: 'no-store' }); if (!response.ok) throw new Error('field points request failed');
    const payload = await response.json(); const points = Array.isArray(payload.points) ? payload.points : [];
    const oldIds = new Set(fieldPoints.map(p => p.id)); const storedIds = new Set(JSON.parse(localStorage.getItem('criticalmap-seen-field-points') || '[]'));
    const newIds = fieldInitialized ? new Set(points.filter(p => !oldIds.has(p.id)).map(p => p.id)) : new Set(points.filter(p => !storedIds.has(p.id)).map(p => p.id));
    fieldPoints = points;
    fieldSeverityPoints = points.filter(p => fieldStatus(p) === 'approved').map(p => ({ ...p, v: p.severity === 'high' ? 0 : p.severity === 'low' ? 2 : 1, x: Number(p.lng), y: Number(p.lat) }));
    renderFieldPoints(points, newIds); renderFieldQueue();
    update(false);
    localStorage.setItem('criticalmap-seen-field-points', JSON.stringify(points.map(p => p.id).slice(-300)));
    if (newIds.size && fieldInitialized) { const newest = points.find(p => p.id === [...newIds].at(-1)); if (newest && fieldStatus(newest) === 'approved') map.setView([newest.lat, newest.lng], Math.max(map.getZoom(), 13), { animate: true }); }
    fieldInitialized = true;
  } catch (error) { console.warn('field points unavailable', error); }
}
loadFieldPoints();
setInterval(loadFieldPoints, 15000);


// ---------- حالة البلاغات من Google Sheet (المعرفات M1, M2 ...) ----------
var sheetStatus;
const STATUS_SHEET='https://docs.google.com/spreadsheets/d/18AsErWYAiBJQsnS4_BpFJ7JMX_Ro0NdHVJ876fMXrcE/gviz/tq?gid=1164566564&headers=1';
const arNorm=v=>String(v??'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/\s+/g,' ').trim();
window.onStatusSheet=res=>{
  if(res.status==='error')return console.warn('تعذر قراءة شيت الحالة',res.errors);
  const cols=res.table.cols.map(c=>arNorm(c.label)),idCol=cols.findIndex(c=>c.toUpperCase()==='ID'),stCol=cols.indexOf(arNorm('الحالة'));
  if(idCol<0||stCol<0)return console.warn('لم يتم العثور على عمود ID أو الحالة',cols);
  const counts=[0,0,0];
  res.table.rows.forEach(r=>{
    if(!/^M\s*-?\s*\d+$/i.test(String(r.c[idCol]?.v??'').trim()))return;
    const s=arNorm(r.c[stCol]?.v);if(!s)return;
    counts[s==='جديد'?0:s===arNorm('تمت المعالجة')?2:1]++;
  });
  sheetStatus=counts;
  const total=counts[0]+counts[1]+counts[2];
  ch.c3.data.datasets[0].data=REPORT_STATUS_ORDER.map(k=>counts[k]);
  ch.c3.options.plugins.proDonut.base=total;ch.c3.update();
};
function loadStatusSheet(){
  const s=document.createElement('script');
  s.src=`${STATUS_SHEET}&tqx=responseHandler:onStatusSheet&_=${Date.now()}`;
  s.onload=s.onerror=()=>s.remove();
  document.head.appendChild(s);
}
loadStatusSheet();setInterval(loadStatusSheet,60000);
