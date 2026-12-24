// عارض صور داخل اللوحة (بدل فتح الصورة في صفحة منفصلة)
// إغلاق: زر ✕ أو Esc أو النقر على الخلفية | تكبير/تصغير: الأزرار أو + و − أو عجلة الماوس أو القرص باللمس
// الضغط مرتين على الصورة: تكبير/رجوع | السحب: تحريك الصورة المكبّرة | الأسهم: الصورة التالية/السابقة
const MIN=.5, MAX=8;
let downTarget=null, root=null, el={}, st={urls:[],i:0,s:1,x:0,y:0}, opener=null, drag=null, moved=false;
const ptr=new Map();
const clamp=v=>Math.min(MAX,Math.max(MIN,v));

function build(){
  root=document.createElement('div');
  root.id='imgBox';root.className='imgbox';root.hidden=true;
  root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label','عارض الصور');
  root.innerHTML=`
    <div class="ib-bar">
      <div class="ib-title"><b></b><span class="ib-count"></span></div>
      <div class="ib-tools">
        <button type="button" data-a="in" title="تكبير (+)" aria-label="تكبير">＋</button>
        <span class="ib-zoom" aria-live="polite">100%</span>
        <button type="button" data-a="out" title="تصغير (−)" aria-label="تصغير">－</button>
        <button type="button" data-a="reset" title="الحجم الأصلي (0)" aria-label="الحجم الأصلي">⟲</button>
      </div>
      <button type="button" class="ib-close" data-a="close" title="إغلاق (Esc)" aria-label="إغلاق">✕</button>
    </div>
    <div class="ib-stage" title="عجلة الماوس للتكبير والتصغير، وبعد التكبير اسحب الصورة أو استخدم Shift مع العجلة لتحريكها">
      <img class="ib-img" alt="صورة البلاغ" draggable="false" referrerpolicy="no-referrer">
      <div class="ib-msg" hidden></div>
      <div class="ib-spin" hidden></div>
    </div>
    <button type="button" class="ib-nav ib-next" data-a="next" title="التالية" aria-label="الصورة التالية">‹</button>
    <button type="button" class="ib-nav ib-prev" data-a="prev" title="السابقة" aria-label="الصورة السابقة">›</button>`;
  document.body.appendChild(root);
  el={title:root.querySelector('.ib-title b'),count:root.querySelector('.ib-count'),zoom:root.querySelector('.ib-zoom'),
      stage:root.querySelector('.ib-stage'),img:root.querySelector('.ib-img'),msg:root.querySelector('.ib-msg'),spin:root.querySelector('.ib-spin'),
      next:root.querySelector('.ib-next'),prev:root.querySelector('.ib-prev')};
  root.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b)return;
    ({in:()=>zoomBy(1.25),out:()=>zoomBy(1/1.25),reset:resetView,close:closeLightbox,next:()=>go(1),prev:()=>go(-1)})[b.dataset.a]()});
  // عجلة الماوس للتكبير حول المؤشر؛ مع Shift تحرّك الصورة رأسيًا/أفقيًا بعد التكبير.
  el.stage.addEventListener('wheel',e=>{e.preventDefault();if(e.shiftKey&&st.s>1.001){st.y-=e.deltaY;st.x-=e.deltaX;apply();return}zoomAt(e.clientX,e.clientY,e.deltaY<0?1.15:1/1.15)},{passive:false});
  el.img.addEventListener('dblclick',e=>{e.preventDefault();if(st.s>1.05)resetView();else zoomAt(e.clientX,e.clientY,2.5/st.s)});
  // سحب بالماوس/اللمس + قرص بإصبعين
  el.stage.addEventListener('pointerdown',e=>{if(e.button)return;ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});moved=false;downTarget=e.target;
    el.stage.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,ox:st.x,oy:st.y};
    if(ptr.size===2){const [a,b]=[...ptr.values()];drag={pinch:Math.hypot(a.x-b.x,a.y-b.y)||1}}el.stage.classList.add('dragging')});
  el.stage.addEventListener('pointermove',e=>{if(!ptr.has(e.pointerId))return;ptr.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(ptr.size===2&&drag&&drag.pinch){const [a,b]=[...ptr.values()],d=Math.hypot(a.x-b.x,a.y-b.y)||1;zoomAt((a.x+b.x)/2,(a.y+b.y)/2,d/drag.pinch);drag.pinch=d;moved=true;return}
    if(drag&&!drag.pinch&&st.s>1){const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>3)moved=true;st.x=drag.ox+dx;st.y=drag.oy+dy;apply()}});
  const up=e=>{ptr.delete(e.pointerId);if(!ptr.size){drag=null;el.stage.classList.remove('dragging')}else if(ptr.size===1){const [p]=[...ptr.values()];drag={x:p.x,y:p.y,ox:st.x,oy:st.y}}};
  el.stage.addEventListener('pointerup',e=>{const wasBackdrop=downTarget===el.stage&&!moved&&ptr.size===1;up(e);if(wasBackdrop)closeLightbox()});
  el.stage.addEventListener('pointercancel',up);
  // لوحة المفاتيح: تُلتقط أولًا حتى لا يتأثر باقي اللوحة (Esc يغلق العارض فقط ويبقيك داخل الداشبورد)
  window.addEventListener('keydown',onKey,true);
}
function onKey(e){
  if(!root||root.hidden)return;
  const k=e.key;
  if(k==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeLightbox();return}
  if(k==='+'||k==='='){e.preventDefault();zoomBy(1.25)}
  else if(k==='-'||k==='_'){e.preventDefault();zoomBy(1/1.25)}
  else if(k==='0'){e.preventDefault();resetView()}
  else if(k==='ArrowLeft'){e.preventDefault();go(1)}     // الاتجاه عربي: اليسار = التالية
  else if(k==='ArrowRight'){e.preventDefault();go(-1)}
  else if(k==='Tab'){ // إبقاء التركيز داخل العارض
    const f=[...root.querySelectorAll('button:not([hidden]),a[href]')].filter(b=>b.offsetParent!==null||b===document.activeElement);
    if(!f.length)return;const i=f.indexOf(document.activeElement),n=e.shiftKey?(i<=0?f.length-1:i-1):(i<0||i===f.length-1?0:i+1);
    e.preventDefault();f[n].focus()}
}
function apply(){
  el.img.style.transform=`translate(${st.x}px,${st.y}px) scale(${st.s})`;
  el.zoom.textContent=Math.round(st.s*100)+'%';
  el.stage.classList.toggle('zoomed',st.s>1.001);
}
function zoomAt(cx,cy,f){
  const r=el.stage.getBoundingClientRect(),ox=cx-(r.left+r.width/2),oy=cy-(r.top+r.height/2);
  const s2=clamp(st.s*f),k=s2/st.s;
  st.x=ox-(ox-st.x)*k;st.y=oy-(oy-st.y)*k;st.s=s2;
  if(Math.abs(st.s-1)<.001||st.s<1){st.s=Math.abs(st.s-1)<.001?1:st.s;st.x=st.y=0}
  apply();
}
function zoomBy(f){const r=el.stage.getBoundingClientRect();zoomAt(r.left+r.width/2,r.top+r.height/2,f)}
function resetView(){st.s=1;st.x=st.y=0;apply()}
function show(i){
  st.i=i;resetView();
  const u=st.urls[i];
  el.count.textContent=st.urls.length>1?`(${i+1} من ${st.urls.length})`:'';
  el.next.hidden=el.prev.hidden=st.urls.length<2;
  el.msg.hidden=true;el.img.style.visibility='hidden';el.spin.hidden=false;
  el.img.onload=()=>{el.spin.hidden=true;el.img.style.visibility='visible'};
  el.img.onerror=()=>{el.spin.hidden=true;el.msg.hidden=false;
    el.msg.innerHTML='<b>تعذّر تحميل الصورة داخل اللوحة</b><span>قد تحتاج الصورة إلى اتصال بشبكة الأمانة أو تسجيل دخول.</span>';
    const a=document.createElement('a');a.href=u;a.target='_blank';a.rel='noopener';a.textContent='فتح الصورة في تبويب جديد';el.msg.appendChild(a)};
  el.img.src=u;
}
function go(d){if(st.urls.length<2)return;show((st.i+d+st.urls.length)%st.urls.length)}
export function openLightbox(urls,index=0,title='صورة البلاغ'){
  if(!urls||!urls.length)return;
  if(!root)build();
  opener=document.activeElement;
  st.urls=urls;el.title.textContent=title;root.hidden=false;
  document.body.classList.add('imgbox-open');
  show(Math.min(Math.max(index,0),urls.length-1));
  root.querySelector('.ib-close').focus();
}
export function closeLightbox(){
  if(!root||root.hidden)return;
  root.hidden=true;el.img.removeAttribute('src');ptr.clear();drag=null;
  document.body.classList.remove('imgbox-open');
  if(opener&&opener.isConnected&&opener.focus)try{opener.focus({preventScroll:true})}catch(_){}
  opener=null;
}
