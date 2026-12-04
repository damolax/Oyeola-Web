(() => {
  'use strict';
  const dialog=document.querySelector('#as-project-dialog');
  if(!dialog||typeof dialog.showModal!=='function')return;
  const get=id=>document.getElementById(id);
  let trigger=null;
  const close=()=>{if(dialog.open)dialog.close()};
  document.querySelectorAll('[data-preview-open]').forEach(button=>button.addEventListener('click',()=>{
    const card=button.closest('.as-project-card');
    if(!card||dialog.open)return;
    const image=card.querySelector('.as-project-media img'),detail=card.querySelector('.as-project-detail'),more=card.querySelector('[data-more-portfolios]');
    trigger=button;
    get('as-dialog-service').textContent=card.querySelector('.as-project-heading h3').textContent;
    get('as-dialog-title').textContent=card.querySelector('.as-project-description h4').textContent;
    get('as-dialog-image').src=image.src;
    get('as-dialog-image').alt=image.alt;
    get('as-dialog-kind').textContent=card.querySelector('.as-project-kind').textContent;
    get('as-dialog-description').textContent=card.querySelector('.as-project-description > p:last-child').textContent;
    const link=get('as-dialog-detail');link.hidden=!detail;
    if(detail){link.href=detail.href;link.textContent=detail.textContent}else link.removeAttribute('href');
    const moreLink=get('as-dialog-more');moreLink.href=more.href;moreLink.textContent=more.textContent;
    if(more.target==='_blank'){moreLink.target='_blank';moreLink.rel='noopener noreferrer'}else{moreLink.removeAttribute('target');moreLink.removeAttribute('rel')}
    get('as-dialog-contact').href='/contact?source=additional-service&service='+encodeURIComponent(card.dataset.service);
    dialog.showModal();dialog.querySelector('.as-dialog-close').focus();
  }));
  dialog.querySelector('.as-dialog-close').addEventListener('click',close);
  dialog.addEventListener('click',e=>{if(e.target===dialog)close()});
  dialog.addEventListener('close',()=>{trigger?.focus({preventScroll:true});trigger=null});
})();