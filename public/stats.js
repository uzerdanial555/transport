// Visitor counts by Vercel Web Analytics. Only the page's own address is sent: anything after ? or #, such as a bus stop or station, is removed first.
// Nothing is sent for people whose browser asks sites not to share their data.
window.vaq=[['beforeSend',e=>{if(navigator.globalPrivacyControl||navigator.doNotTrack==='1')return null;const u=new URL(e.url);return{...e,url:u.origin+u.pathname}}]];
