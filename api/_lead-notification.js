// Provider acceptance is not proof of inbox receipt. Do not notify twice when the capture already used email.
export async function notifyOwner({capture,resendConfigured,resend,fallback}){
  if(capture==='email')return 'provider-accepted';
  if(capture!=='neon')return 'unconfirmed';
  if(resendConfigured){
    try{await resend();return 'provider-accepted'}catch{}
  }
  try{await fallback();return 'provider-accepted'}catch{return 'unconfirmed'}
}
