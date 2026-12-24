import { getSql, logDatabaseError } from './_neon.js';
function esc(v){return String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}

const knownCovers=Object.freeze({'how-to-launch-your-first-website-online':'/assets/blog/how-to-launch-your-first-website-online.svg','new-website-not-showing-on-google':'/assets/blog/new-website-not-on-google.svg','website-launch-checklist-hidden-failures':'/assets/blog/website-launch-checklist.svg'});
const serviceLinks=Object.freeze({'track-whatsapp-calls-bookings-ga4':['/services/booking-website','See booking website packages'],'website-traffic-no-customers':['/services/booking-website','See booking website packages'],'why-shoppers-abandon-checkout':['/services/ecommerce-website','See how I improve online stores'],'shopify-products-on-chatgpt':['/services/ecommerce-website','See how I improve online stores'],'post-christmas-ecommerce-sales':['/services/ecommerce-website','See how I improve online stores'],'slow-mobile-website':['/services/website-growth-setup','See how I improve existing websites']});
function safeUrl(v){const value=String(v||'').trim();if(/^\/(?:api\/portal-media\?id=[a-f0-9-]{36}|assets\/blog\/[a-z0-9/_.-]+)$/i.test(value))return value;try{const u=new URL(value);return u.protocol==='https:'?u.href:''}catch{return''}}

function seriesLabel(data){
 const value=data?.series_date;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return '';
 const day=new Date(value+'T00:00:00Z');
 if(isNaN(+day))return '';
 return day.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})+' issue';
}
function rich(v){
 const source=esc(String(v||''));
 return source
 .replace(/\[\[blog:([a-z0-9-]+)\|([^\]|]{1,200})\]\]/g,(_,slug,label)=>'<a href="/blog/'+slug+'">'+label+'</a>')
 .replace(/\[([^\]\n]{1,140})\]\((https:\/\/[^\s)]+|\/[a-z0-9/_-]+)\)/gi,(_,label,url)=>'<a href="'+url+'" rel="noopener noreferrer">'+label+'</a>')
 .replace(/\*\*([^*\n]{1,500})\*\*/g,'<strong>$1</strong>')
 .replace(/`([^`\n]{1,200})`/g,'<code>$1</code>');
}

function readTime(blocks){const txt=(blocks||[]).map(b=>[b.text,b.caption,...(b.items||[]),...(b.rows||[]).flat()].filter(x=>typeof x==='string').map(x=>x.replace(/<[^>]*>/g,' ')).join(' ')).join(' ');return Math.max(1,Math.ceil(txt.trim().split(/\s+/).filter(Boolean).length/220))}

function blockHtml(b){
 if(!b||typeof b!=='object')return '';
 const text=rich(b.text||''),cap=b.caption?'<figcaption>'+esc(b.caption)+'</figcaption>':'';
 if(b.type==='paragraph')return '<p>'+text+'</p>';
 if(b.type==='heading'){const n=[2,3,4].includes(Number(b.level))?Number(b.level):2;return '<h'+n+'>'+text+'</h'+n+'>'}
 if(b.type==='quote')return '<blockquote><p>'+text+'</p>'+cap+'</blockquote>';
 if(b.type==='callout')return '<aside class="blog-callout">'+text+'</aside>';
 if(b.type==='divider')return '<hr>';
 if(b.type==='list')return '<'+(b.ordered?'ol':'ul')+'>'+((b.items||[]).slice(0,100).map(i=>'<li>'+rich(i)+'</li>').join(''))+'</'+(b.ordered?'ol':'ul')+'>';
 if(b.type==='image'){const url=safeUrl(b.url);return url?'<figure><a href="'+esc(url)+'" data-blog-image><img loading="lazy" src="'+esc(url)+'" alt="'+esc(b.alt||b.caption||'Article image')+'"></a>'+cap+'</figure>':''}
 if(b.type==='gallery'){return '<div class="blog-gallery">'+(b.items||[]).slice(0,12).map(i=>{const u=safeUrl(i.url);return u?'<a href="'+esc(u)+'" data-blog-image><img loading="lazy" src="'+esc(u)+'" alt="'+esc(i.alt||'Gallery image')+'"></a>':''}).join('')+'</div>'}
 if(b.type==='table'){return '<div class="blog-table-wrap"><table>'+(b.rows||[]).slice(0,30).map((r,i)=>'<tr>'+r.slice(0,8).map(v=>'<'+(i?'td':'th')+'>'+rich(v)+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</table></div>'}
 if(b.type==='related_article'){const link=String(b.slug||'');return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(link)?'<aside class="blog-related-inline"><span>Read next</span><a href="/blog/'+link+'">'+esc(b.text||'Related article')+' →</a></aside>':''}
 if(b.type==='button'){const u=safeUrl(b.url);return u?'<p><a class="btn" href="'+esc(u)+'" rel="noopener">'+esc(b.label||'Learn more')+' ↗</a></p>':''}
 if(b.type==='video'){let id='';try{const u=new URL(b.url);if(u.hostname==='youtu.be')id=u.pathname.slice(1);if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname))id=u.searchParams.get('v')||''}catch{}return /^[a-zA-Z0-9_-]{11}$/.test(id)?'<div class="blog-video"><iframe loading="lazy" title="Embedded video" allowfullscreen src="https://www.youtube-nocookie.com/embed/'+id+'"></iframe></div>':''}
 return '';
}
export default async function handler(req,res){
 if(req.method!=='GET')return res.status(405).end();
 const slug=String(req.query.slug||'').toLowerCase();
 if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))return res.status(404).send('Article not found');
 try{
   const sql=getSql();
   const rows=await sql`select * from cms_items where item_type='blog' and status='published' and slug=${slug} limit 1`;
   if(!rows.length)return res.status(404).send('Article not found');
   const post=rows[0],d=post.data||{},blocks=Array.isArray(d.blocks)?d.blocks:[],cover=safeUrl(d.cover_url)||(Object.hasOwn(knownCovers,slug)?knownCovers[slug]:''),url='https://www.oyeolaonline.com/blog/'+slug,title=String(d.seo_title||post.title)+' | Oyeola Online',desc=String(d.seo_description||d.excerpt||'Insights from Oyeola Online').slice(0,200);
   const created=post.created_at?new Date(post.created_at).toISOString():'',updated=post.updated_at?new Date(post.updated_at).toISOString():'',count=readTime(blocks),author=String(d.author_name||'Oyeola Online');
   const others=await sql`SELECT slug,title,data FROM cms_items WHERE item_type='blog' AND status='published' AND slug<>${slug} ORDER BY updated_at DESC LIMIT 30`;
   const tags=new Set(Array.isArray(d.tags)?d.tags.map(t=>String(t).toLowerCase()):[]);
   const recommended=others.map(p=>({p,score:(Array.isArray(p.data?.tags)?p.data.tags:[]).filter(t=>tags.has(String(t).toLowerCase())).length+(p.data?.category&&p.data.category===d.category?1:0)})).sort((a,b)=>b.score-a.score).slice(0,3);
   const relatedSection=recommended.length?'<section class="blog-related-posts"><h2>Explore more from the journal</h2><div class="blog-related-links">'+recommended.map(x=>'<a href="/blog/'+encodeURIComponent(x.p.slug)+'">'+esc(x.p.title)+' ↗</a>').join('')+'</div></section>':'';
   const bundled=/^\/assets\/blog\/[a-z0-9-]+-editorial\.webp$/.test(cover);
   const responsive=bundled?' width="1280" height="801" srcset="'+esc(cover.replace(/\.webp$/, '-sm.webp'))+' 720w, '+esc(cover)+' 1280w" sizes="(max-width: 1100px) 100vw, 1100px"':'';
   const article='<article class="blog-article container"><a class="project-backlink" href="/blog">← All articles</a><div class="blog-article-heading"><p class="eyebrow">Oyeola Journal'+(seriesLabel(d)?' · '+esc(seriesLabel(d)):'')+'</p><h1>'+esc(post.title)+'</h1><p class="blog-summary">'+esc(d.excerpt||'')+'</p><p class="blog-date">Published <time class="blog-local-time" datetime="'+created+'">'+esc(new Date(created).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}))+'</time> · '+count+' min read · By '+esc(author)+'</p></div>'+(cover?'<figure class="blog-cover"><img src="'+esc(cover)+'" alt="'+esc(d.cover_alt||post.title)+'" fetchpriority="high"'+responsive+'></figure>':'')+'<div class="blog-body">'+blocks.map(blockHtml).join('')+'</div>'+relatedSection+'<nav class="blog-back"><a class="btn secondary" href="/blog">← More articles</a>'+(Object.hasOwn(serviceLinks,slug)?'<a class="text-link" href="'+serviceLinks[slug][0]+'">'+serviceLinks[slug][1]+' →</a>':'')+'<a class="text-link" href="/contact">Start a project ↗</a></nav></article>';
   const ogCover=cover.startsWith('/')?'https://www.oyeolaonline.com'+cover:cover;
   const schema=JSON.stringify({'@context':'https://schema.org','@type':'BlogPosting',headline:post.title,description:desc,datePublished:created,dateModified:updated,mainEntityOfPage:url,image:ogCover||undefined,author:{'@type':author==='Oyeola Online'?'Organization':'Person',name:author},publisher:{'@type':'Organization',name:'Oyeola Online'}});
   const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><meta name="description" content="'+esc(desc)+'"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="'+url+'"><meta property="og:type" content="article"><meta property="og:title" content="'+esc(post.title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:url" content="'+url+'">'+(cover?'<meta property="og:image" content="'+esc(ogCover)+'"><meta property="og:image:alt" content="'+esc(d.cover_alt||post.title)+'">':'')+'<link rel="icon" type="image/png" sizes="96x96" href="/assets/logos/favicon-96.png"><link rel="stylesheet" href="/assets/css/styles.css"><link rel="stylesheet" href="/assets/css/blog.css?v=20261204-covers"><script type="application/ld+json">'+schema.replace(/</g,'\\u003c')+'</script><script>try{document.documentElement.dataset.theme=localStorage.getItem("oyeola-theme")||"dark"}catch(e){}</script></head><body><header class="site-header"></header><main>'+article+'</main><section class="cta-band"><div class="container cta-inner"><div><p class="eyebrow">Have an idea?</p><h2>Let\'s build something useful.</h2></div><a class="btn" href="/contact">Tell me about it</a></div></section><footer class="footer"></footer><script src="/assets/js/site.js"></script><script src="/assets/js/blog.js?v=20261213-journal"></script></body></html>';
   res.setHeader('Content-Type','text/html; charset=utf-8');res.setHeader('Cache-Control','public, s-maxage=60, stale-while-revalidate=300');return res.status(200).send(html);
 }catch(e){logDatabaseError('Blog page error',e);return res.status(503).send('The article is temporarily unavailable.')}
}
