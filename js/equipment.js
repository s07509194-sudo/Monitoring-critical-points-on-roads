// معدات الطوارئ حسب القطاعات الاتجاهية الأربعة: شمال، غرب، جنوب، شرق.
const ZONES=['شمال','غرب','جنوب','شرق'], SIDE=ZONES, MEN='عمال';
const BY_CO={
  'شركة النعيم':[
    ['وايت تسليك',[3,2,1,1]],
    ['وايت شفط',[2,3,1,1]],
    ['بوبكات',[2,2,1,1]],
    ['ونش',[0,0,1,0]],
    ['دينا',[5,5,2,2]],
    ['عمال',[19,19,9,9]]
  ],
  'شركة شبه الجزيرة':[
    ['دورية',[4,2,1,1]],
    ['دينة',[6,5,3,3]],
    ['مكانس',[4,2,1,1]],
    ['بوبكات',[4,2,1,2]],
    ['JCB',[1,1,2,1]],
    ['تانكات شفط',[5,3,2,4]],
    ['عمال',[32,23,18,17]]
  ],
  'الأمانة':[
    ['بلدوزر مجنزر',[4,2,1,1]],
    ['بوكلين مجنزر',[1,0,0,0]],
    ['حفار بكفرات',[1,1,0,0]],
    ['حفار مجنزر',[1,1,0,0]],
    ['دينا كبير',[1,1,0,1]],
    ['دينا وايت',[0,0,0,1]],
    ['رأس تريلا مع اللوليد',[1,2,1,1]],
    ['رافعة شوكية',[1,1,0,0]],
    ['سطحة',[0,1,0,0]],
    ['شيول',[8,6,5,4]],
    ['قلاب',[17,12,9,9]],
    ['معدة كنس شيول صغير انزلاقي',[0,0,1,0]],
    ['معدة مدحلة',[0,0,0,1]],
    ['وايت',[6,5,3,3]],
    ['مضخات',[22,16,13,13]],
    ['عمال',[36,27,21,21]]
  ]
};
let company='الكل', selected=new Set([0,1,2,3]);
const sum=a=>a.reduce((t,n)=>t+n,0);
const CO_COLOR={'الكل':'#087f73','شركة النعيم':'#d98e04','شركة شبه الجزيرة':'#0284c7','الأمانة':'#7c3aed'};
// ربط شريط الشركات تحت الخريطة بجدول المعدات
export const setCompany=c=>{company=BY_CO[c]?c:'الكل'};
export const getCompany=()=>company;
// صفوف الجدول للشركة المختارة (أو مجموع الكل مع دمج المعدات المتشابهة بالاسم)، والعمال في آخر الجدول
const rows=()=>{
  const m=new Map();
  (company==='الكل'?Object.keys(BY_CO):[company]).forEach(c=>BY_CO[c].forEach(([n,v])=>{const o=m.get(n)||[0,0,0,0];m.set(n,o.map((x,z)=>x+v[z]))}));
  const all=[...m.entries()];
  return [...all.filter(r=>r[0]!==MEN),...all.filter(r=>r[0]===MEN)];
};
export function zoneTotals(z){const r=rows();return {eq:sum(r.filter(x=>x[0]!==MEN).map(x=>x[1][z])),men:sum(r.filter(x=>x[0]===MEN).map(x=>x[1][z]))}}
export function renderEquipment(sel,onChange){
  selected=sel;
  const box=document.getElementById('eqTable'), r=rows(), eq=r.filter(x=>x[0]!==MEN), men=r.filter(x=>x[0]===MEN), ids=[...selected];
  const pick=a=>sum(ids.map(z=>a[z]));
  const cell=(n,z,max)=>`<td class="${selected.has(z)?'':'dim'}" style="background:rgba(8,127,115,${(.06+.5*n/max).toFixed(2)})">${n}</td>`;
  box.innerHTML=`<div class="em-kpi"><span style="--k:#087f73"><b>${sum(eq.map(x=>pick(x[1])))}</b><em>معدة</em></span><span style="--k:#4f46e5"><b>${sum(men.map(x=>pick(x[1])))}</b><em>عامل</em></span></div>
  <div class="em-co">${['الكل',...Object.keys(BY_CO)].map(c=>`<button class="${c===company?'on':''}" data-c="${c}" style="--k:${CO_COLOR[c]||'#087f73'}">${c}</button>`).join('')}</div>
  <table><tr><th>المعدة</th>${ZONES.map((n,z)=>`<th class="${selected.has(z)?'':'dim'}">${n}</th>`).join('')}<th>الإجمالي</th></tr>
  ${r.map(([t,v])=>`<tr><th>${t}</th>${v.map((n,z)=>cell(n,z,Math.max(...v,1))).join('')}<td class="sumc">${pick(v)}</td></tr>`).join('')}</table>`;
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{company=b.dataset.c;onChange()});
}

// عرض معدات الأنفاق التابعة للشركة المختارة من شريط الشركات.
export function renderTunnelEquipment(items,companyName='رايات'){
  const box=document.getElementById('eqTable');
  const rows=items.filter(d=>String(d.company||'').includes(companyName));
  const n=v=>Number(v)||0, total=k=>rows.reduce((t,d)=>t+n(d[k]),0);
  box.innerHTML=`<div class="em-kpi"><span style="--k:#ea580c"><b>${rows.length}</b><em>نفق ${companyName}</em></span><span style="--k:#7c3aed"><b>${total('totalEquipment')}</b><em>إجمالي المعدات</em></span></div>
  <table class="tn-table rayat-table"><tr><th>النفق</th><th>مضخات</th><th>مولدات</th><th>وايت شفط</th><th>إجمالي المعدات</th></tr>
  ${rows.map(d=>`<tr><th class="tn">${tShort(d.name)}</th><td>${n(d.pumps)}</td><td>${n(d.generators)}</td><td>${n(d.vacuumTrucks)}</td><td>${n(d.totalEquipment)}</td></tr>`).join('')}
  <tr class="rayat-total"><th>الإجمالي</th><td>${total('pumps')}</td><td>${total('generators')}</td><td>${total('vacuumTrucks')}</td><td>${total('totalEquipment')}</td></tr></table>`;
}

// ---------- وضع الأنفاق: الجدول يتحول لعرض بيانات الأنفاق وتفاصيل النفق المختار ----------
const tPh=v=>{const d=String(v||'').replace(/\D/g,'');return !d?'—':(d.length===9&&d[0]==='5'?'0'+d:d)};
const tTel=v=>{const p=tPh(v);return p==='—'?p:`<a href="tel:${p}">${p}</a>`};
const tShort=n=>String(n||'').replace(/^نفق\s+/,'');
export function renderTunnels(items,sel,{onSelect,onBack}){
  const box=document.getElementById('eqTable'),n=v=>Number(v)||0;
  if(sel==null){
    const tot=sum(items.map(d=>n(d.totalEquipment)));
    box.innerHTML=`<div class="em-kpi"><span style="--k:#ea580c"><b>${items.length}</b><em>نفق</em></span><span style="--k:#087f73"><b>${tot}</b><em>معدة</em></span></div>
    <table class="tn-table"><tr><th>النفق</th><th>مضخات</th><th>مولدات</th><th>وايت</th><th>فتحات</th></tr>
    ${items.map((d,i)=>`<tr class="tn-row" data-i="${i}" title="${d.name||''}"><th class="tn">${tShort(d.name)}</th><td>${n(d.pumps)}</td><td>${n(d.generators)}</td><td>${n(d.vacuumTrucks)}</td><td>${n(d.drainOpenings)}</td></tr>`).join('')}</table>`;
    box.querySelectorAll('.tn-row').forEach(r=>r.onclick=()=>onSelect(+r.dataset.i));
    return;
  }
  const d=items[sel]||{};
  const kv=(k,v,c='')=>`<div class="tn-kv ${c}"><span>${k}</span><b>${v||'—'}</b></div>`;
  const st=(k,v,c)=>`<div class="tn-st" style="--k:${c}"><b>${v||0}</b><span>${k}</span></div>`;
  box.innerHTML=`<div class="tn-head"><button class="tn-back" type="button">› كل الأنفاق</button>${d.code?`<span class="tn-code">${d.code}</span>`:''}</div>
  <div class="tn-name">${d.name||'نفق'}</div>
  <div class="tn-stats">${st('مضخات',d.pumps,'#0284c7')}${st('مولدات',d.generators,'#d98e04')}${st('وايت شفط',d.vacuumTrucks,'#7c3aed')}${st('فتحات تصريف',d.drainOpenings,'#0f766e')}${st('إجمالي المعدات',d.totalEquipment,'#ea580c')}</div>
  ${kv('الطول',d.length?d.length+' م':'')}${kv('الشركة',d.company,'tn-co')}${kv('المهندس المسؤول',d.engineer)}${kv('رقم المهندس',tTel(d.engineerPhone))}${kv('الفرقة الميدانية',d.team)}${kv('المراقب',d.supervisor)}${kv('رقم المراقب',tTel(d.supervisorPhone))}${kv('المعدات المتاحة',d.equipment)}`;
  box.querySelector('.tn-back').onclick=onBack;
}
