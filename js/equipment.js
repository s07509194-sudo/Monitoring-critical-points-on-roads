// معدات الطوارئ. ترتيب الأعمدة بترتيب القطاعات: أحد (شمال)، العقيق (غرب)، قباء (جنوب)، العوالي (شرق)
// معدات الحرم موزعة على النطاقات الأربعة
const ZONES=['أحد','العقيق','قباء','العوالي'], SIDE=['شمال','غرب','جنوب','شرق'];
const TYPES=['وايت تسليك','وايت شفط','بوبكات','ونش','دينا','عمال'], W=5; // W = صف العمال
const BY_CO={
  'شركة النعيم':      [[3,2,1,1],[2,3,1,1],[2,2,1,1],[0,0,1,0],[5,5,2,2],[19,19,9,9]],
  'شركة شبه الجزيرة': [[2,3,1,1],[2,2,2,1],[2,2,1,1],[0,0,0,1],[4,4,3,3],[18,18,10,10]],
  'الأمانة':          [[2,2,1,2],[3,2,1,1],[2,2,1,1],[1,0,0,0],[5,5,2,2],[19,19,9,9]]
};
let company='الكل', selected=new Set([0,1,2,3]);
const sum=a=>a.reduce((t,n)=>t+n,0);
const matrix=()=>TYPES.map((_,t)=>ZONES.map((_,z)=>sum((company==='الكل'?Object.keys(BY_CO):[company]).map(c=>BY_CO[c][t][z]))));
export function zoneTotals(z){const m=matrix();return {eq:sum(m.slice(0,W).map(r=>r[z])),men:m[W][z]}}
export function renderEquipment(sel,onChange){
  selected=sel;
  const box=document.getElementById('eqTable'), m=matrix(), ids=[...selected];
  const pick=r=>sum(ids.map(z=>r[z]));
  const cell=(n,z,max)=>`<td class="${selected.has(z)?'':'dim'}" style="background:rgba(8,127,115,${(.06+.5*n/max).toFixed(2)})">${n}</td>`;
  box.innerHTML=`<div class="em-kpi"><span><b>${sum(m.slice(0,W).map(pick))}</b>معدة</span><span><b>${pick(m[W])}</b>عامل</span></div>
  <div class="em-co">${['الكل',...Object.keys(BY_CO)].map(c=>`<button class="${c===company?'on':''}" data-c="${c}">${c}</button>`).join('')}</div>
  <table><tr><th>المعدة</th>${ZONES.map((n,z)=>`<th class="${selected.has(z)?'':'dim'}">${n}<small>${SIDE[z]}</small></th>`).join('')}<th>الإجمالي</th></tr>
  ${TYPES.map((t,i)=>`<tr><th>${t}</th>${m[i].map((n,z)=>cell(n,z,Math.max(...m[i],1))).join('')}<td class="sumc">${pick(m[i])}</td></tr>`).join('')}</table>`;
  box.querySelectorAll('button').forEach(b=>b.onclick=()=>{company=b.dataset.c;onChange()});
}
