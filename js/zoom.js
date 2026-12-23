// ضغطتين على زرار ⤢ يكبّر الرسم أو الجدول ضعف الطول والعرض (بحد أقصى حجم الشاشة)، وضغطتين أو Esc للرجوع
let open=null;
function redraw(p,s){p.querySelectorAll('canvas').forEach(c=>{const ch=window.Chart&&Chart.getChart(c);if(ch){ch.options.devicePixelRatio=devicePixelRatio*s;ch.resize(c.parentElement.clientWidth,c.parentElement.clientHeight)}})}
function close(){
  if(!open)return;
  const {p,parent}=open;open=null;
  p.classList.remove('zoomed');p.style.removeProperty('transform');parent.classList.remove('zoom-host');redraw(p,1);
}
function zoom(p){
  if(open){const same=open.p===p;close();if(same)return}
  p.classList.add('zoomed');p.parentElement.classList.add('zoom-host');
  const r=p.getBoundingClientRect();
  const s=Math.min(2,(innerWidth-20)/r.width,(innerHeight-20)/r.height);
  const z=r.width/p.offsetWidth||1; // الصفحة نفسها قد تكون مصغّرة بـ CSS zoom
  p.style.setProperty('transform',`translate(${(innerWidth/2-(r.left+r.width/2))/z}px,${(innerHeight/2-(r.top+r.height/2))/z}px) scale(${s})`,'important');
  open={p,parent:p.parentElement};redraw(p,s);
}
document.querySelectorAll('.panel').forEach(p=>{
  const isSeason=p.classList.contains('season-success-panel');
  if(!p.querySelector('canvas,#eqTable')&&!isSeason)return;
  const b=document.createElement('button');
  b.type='button';b.className='zoom-btn';b.textContent='⤢';b.title='اضغط مرتين للتكبير أو الرجوع';b.setAttribute('aria-label',b.title);
  if(isSeason){b.title='تكبير مؤشرات قياس الأداء';b.setAttribute('aria-label',b.title);b.onclick=e=>{e.stopPropagation();zoom(p)}}
  else{b.onclick=e=>{e.stopPropagation();if(e.detail===0)zoom(p)};b.ondblclick=e=>{e.stopPropagation();zoom(p)}}
  p.appendChild(b);
});
addEventListener('keydown',e=>{if(e.key==='Escape')close()});
addEventListener('resize',close);
