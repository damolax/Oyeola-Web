// Provider acceptance is not proof of inbox receipt. Do not notify twice when the capture already used email.
export async function notifyOwner({capture,resendConfigured,resend,fallback}){
  if(capture==='email')return 'provider-accepted';
  if(capture!=='neon')return 'unconfirmed';
  if(resendConfigured){
    try{await resend();return 'provider-accepted'}catch{}
  }
  try{await fallback();return 'provider-accepted'}catch{return 'unconfirmed'}
}

// Record only allowlisted notification states; no message contents or credentials.
export async function persistOwnerNotification(sql,slug,status,checkedAt=new Date().toISOString()){
  if(!['pending','provider-accepted','unconfirmed'].includes(status)) throw new Error('Invalid notification state');
  return sql`update cms_items set data=data || ${JSON.stringify({owner_notification:status,owner_notification_checked_at:checkedAt})}::jsonb, updated_at=now() where item_type='lead' and slug=${slug}`;
}
