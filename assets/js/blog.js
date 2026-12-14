(function blogUI(){
 const $=(s,r=document)=>r.querySelector(s);
 const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const textFromHTML=s=>String(s||'').replace(/<[^>]+>/g,' ').replace(/&[a-z0-9#]+;/gi,' ');
 const timeToRead=blocks=>Math.max(1,Math.ceil((blocks||[]).map(b=>[b.text,b.caption,...(b.items||[]),...(b.rows||[]).flat()].filter(x=>typeof x==='string').map(textFromHTML).join(' ')).join(' ').trim().split(/\s+/).filter(Boolean).length/220));
 const fmtDate=raw=>{if(!raw)return'';const d=new Date(raw);return isNaN(+d)?'':d.toLocaleString(undefined,{day:'numeric',month:'short',year:'numeric',hour:'numeric',minute:'2-digit'})};
 const knownCovers=Object.freeze({'how-to-launch-your-first-website-online':'/assets/blog/how-to-launch-your-first-website-online.svg','new-website-not-showing-on-google':'/assets/blog/new-website-not-on-google.svg','website-launch-checklist-hidden-failures':'/assets/blog/website-launch-checklist.svg'});
 const coverFor=slug=>Object.hasOwn(knownCovers,slug)?knownCovers[slug]:'';
 // Only the bundled editorial images have a smaller card rendition.
 function seriesLabel(data){
 const value=data?.series_date;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';
 const day=new Date(value+'T00:00:00Z');
 if(isNaN(+day))return '';
 return day.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})+' issue';
}
 const cardCover=(slug,cover)=>{
  if(/^\/assets\/blog\/[a-z0-9-]+-editorial\.webp$/.test(cover))return cover.replace(/\.webp$/, '-sm.webp');
  return cover;
 };
 const card=p=>{const d=p.data||{},url='/blog/'+encodeURIComponent(p.slug),cover=d.cover_url&&(/^(?:https?:\/\/|\/(?:api\/portal-media|assets\/blog)\b)/i.test(d.cover_url))?d.cover_url:coverFor(p.slug),desc=(d.excerpt||p.excerpt||'').slice(0,150);return `<article class="blog-card"><a href="${url}" class="blog-card-image" data-cover-fallback="${esc(cardCover(p.slug,cover)!==cover?cover:coverFor(p.slug))}" aria-label="Read ${esc(p.title)}">${cover?`<img src="${esc(cardCover(p.slug,cover))}" alt="${esc(d.cover_alt||p.title)}" loading="lazy" decoding="async">`:'<span class="blog-card-placeholder">Oyeola<br>Journal</span>'}</a><div class="blog-card-body"><p class="blog-card-meta">${seriesLabel(d)?`<span>${esc(seriesLabel(d))}</span>`:`<time datetime="${esc(p.created_at||'')}">${esc(fmtDate(p.created_at))}</time>`}<span aria-hidden="true">·</span><span>${timeToRead(d.blocks)} min read</span></p><h3><a href="${url}">${esc(p.title)}</a></h3>${desc?`<p class="blog-card-excerpt">${esc(desc)}</p>`:''}<a class="text-link" href="${url}">Read article ↗</a></div></article>`};
 async function fetchPosts(){
  try{
   const r=await fetch('/api/content?type=blog',{cache:'no-store'});
   const data=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(data.error||'The article service is unavailable.');
   return {posts:data.items||[],error:''};
  }catch(e){return {posts:[],error:e.message||'Could not load articles.'}}
 }
 document.addEventListener('error',event=>{
  const img=event.target;if(img?.tagName!=='IMG'||!img.closest('.blog-card-image'))return;
  const place=img.parentElement;const fallback=place.dataset.coverFallback;
  if(fallback&&img.getAttribute('src')!==fallback){img.src=fallback;return;}
  img.remove();place.innerHTML='<span class="blog-card-placeholder">Oyeola<br>Journal</span>';
 },true);
 function setupFilters(list){
  const bar=$('#journal-filters'),search=$('#blog-search'),topics=$('#journal-topics');
  if(!bar||!search)return posts=>{if(posts.length)list.innerHTML=posts.map(card).join('')};
  const reset=$('#journal-reset'),count=$('#journal-count');
  const month=$('#journal-month'),length=$('#journal-length'),sort=$('#journal-sort');
  const controls={month,length,sort};
  const newest=(a,b)=>b.date-a.date;
  const orders=new Map([['oldest',(a,b)=>a.date-b.date],
   ['shortest',(a,b)=>a.minutes-b.minutes],['longest',(a,b)=>b.minutes-a.minutes],
   ['az',(a,b)=>a.title.localeCompare(b.title)],['za',(a,b)=>b.title.localeCompare(a.title)]]);
  const groups=new Map([['Search','SEO & search'],['SEO Diagnostics','SEO & search'],
   ['Website operations','Website care'],['Website Quality Assurance','Website care'],['Website Launch Guides','Launch guides']]);
  const params=new URLSearchParams(location.search);
  let desiredMonth=params.get('month')||'',lastSort=null;
  for(const [key,control] of Object.entries(controls))if([...control.options].some(o=>o.value===params.get(key)))control.value=params.get(key);
  let selected=params.get('topic')||'',entries=[];
  search.value=params.get('q')||'';
  const empty=document.createElement('p');empty.className='blog-empty';
  empty.textContent='No articles match these filters. Try changing or clearing the filters.';
  function render(sync=true){
   const q=search.value.trim().toLowerCase();
   if(lastSort!==sort.value){
    lastSort=sort.value;
    const compare=orders.get(lastSort)||newest;
    const ordered=entries.slice().sort((a,b)=>compare(a,b)||newest(a,b));
    list.append(...ordered.map(x=>x.node),empty);
   }
   let n=0;
   for(const {node,label,keywords,period,range} of entries){
    node.hidden=!!((month.value&&month.value!==period)||(length.value&&length.value!==range)||(selected&&selected!==label)||(q&&!keywords.includes(q)));
    if(!node.hidden)n++;
   }
   for(const button of topics.children)button.setAttribute('aria-pressed',String(button.value===selected));
   count.textContent=n+' '+(n===1?'article':'articles');
   reset.hidden=!selected&&!q&&!month.value&&!length.value&&!sort.value;
   empty.hidden=n>0;
   if(sync){
    const u=new URL(location.href);
    for(const [key,value] of [['topic',selected],['q',search.value.trim()],...Object.entries(controls).map(([key,el])=>[key,el.value])])
     value?u.searchParams.set(key,value):u.searchParams.delete(key);
    history.replaceState(history.state,'',u);
   }
  }
  topics.onclick=e=>{if(e.target.tagName==='BUTTON'){selected=e.target.value;render()}};
  search.addEventListener('input',()=>render());
  for(const control of Object.values(controls))control.onchange=()=>{desiredMonth=month.value;render()};
  reset.onclick=()=>{desiredMonth='';for(const control of Object.values(controls))control.value='';selected='';search.value='';render();search.focus()};
  return posts=>{
   if(posts.length)list.innerHTML=posts.map(card).join('');
   entries=[...list.querySelectorAll('.blog-card')].map((node,i)=>{
    const d=posts[i]?.data||{},category=String(d.category||node.dataset.category||'Other').trim();
    const label=groups.get(category)||category||'Other';
    const keywords=[node.querySelector('h3')?.textContent,d.excerpt||node.querySelector('.blog-card-excerpt')?.textContent,category,label,Array.isArray(d.tags)?d.tags.join(' '):''].join(' ').toLowerCase();
    const issue=seriesLabel(d)?d.series_date:node.dataset.date;
    const date=Date.parse(issue||node.querySelector('time')?.dateTime)||0;
    const local=new Date(date);
    const period=issue?issue.slice(0,7):date?local.getFullYear()+'-'+String(local.getMonth()+1).padStart(2,'0'):'';
    const minutes=parseInt(node.querySelector('.blog-card-meta span:last-child')?.textContent,10)||1;
    const range=minutes<=5?'short':minutes<=8?'medium':'long';
    return {node,label,keywords,period,minutes,range,date,title:node.querySelector('h3').textContent.trim()};

   });
   lastSort=null;
   const periods=[...new Set(entries.map(x=>x.period).filter(Boolean))].sort().reverse();
   month.replaceChildren(new Option('All dates',''),...periods.map(value=>new Option(
    new Date(value+'-01T00:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}),value)));
   month.value=periods.includes(desiredMonth)?desiredMonth:'';
   const labels=[...new Set(entries.map(x=>x.label))].sort((a,b)=>a.localeCompare(b));
   if(posts.length&& !labels.includes(selected))selected='';
   const focus=topics.contains(document.activeElement)?document.activeElement.value:null;
   topics.replaceChildren(...['',...labels].map(label=>{
    const b=document.createElement('button');b.type='button';b.value=label;b.textContent=label||'All topics';return b;
   }));
   bar.hidden=false;render(false);
   if(focus!==null)[...topics.children].find(b=>b.value===focus)?.focus({preventScroll:true});
  };
 }
 async function init(){
  document.querySelectorAll('.blog-local-time').forEach(el=>{if(el.dateTime)el.textContent=fmtDate(el.dateTime)});
  const home=$('[data-blog-home]'),list=$('[data-blog-list]');
  if(!home&&!list)return;
  const populate=list?setupFilters(list):null;
  const fallback=list?.querySelector('.blog-card');
  if(fallback)populate([]);
  const loaded=await fetchPosts();
  const posts=loaded.posts.sort((a,b)=>new Date(b.data?.series_date||b.created_at)-new Date(a.data?.series_date||a.created_at));
  if(home){if(!posts.length){home.hidden=true}else{home.hidden=false;const track=$('[data-blog-track]',home);track.innerHTML=posts.slice(0,10).map(card).join('');const move=(dir)=>track.scrollBy({left:dir*Math.max(track.clientWidth*.75,280),behavior:'smooth'});$('[data-blog-prev]',home)?.addEventListener('click',()=>move(-1));$('[data-blog-next]',home)?.addEventListener('click',()=>move(1));}}
  if(!list||(!posts.length&&fallback))return;
  if(loaded.error){list.innerHTML='<div class="blog-load-error" role="alert"><h3>Articles are temporarily unavailable</h3><button type="button" id="blog-retry">Try again</button></div>';$('#blog-retry')?.addEventListener('click',()=>location.reload());return}
  populate(posts);
 }
 init();
})();