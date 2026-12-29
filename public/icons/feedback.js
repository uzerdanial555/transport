// The feedback box. Fetched the first time someone opens it (see app.js), so it adds nothing to opening the app.
// It is in icons/ because the firewall lets phones download everything in that folder.
{
const $=i=>document.getElementById(i);
$('fbshot').onchange=()=>{$('fbdrop').hidden=!$('fbshot').files.length};
$('fbdrop').onclick=()=>{$('fbshot').value='';$('fbdrop').hidden=true;$('fbshot').focus()};
// Redrawn smaller before sending, which also leaves behind the photo's hidden details, such as where it was taken.
async function shrink(file){
 const img=await createImageBitmap(file);
 for(const [side,quality] of [[1600,.8],[1200,.7],[800,.6]]){
  const k=Math.min(1,side/Math.max(img.width,img.height)),c=document.createElement('canvas');c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  const data=c.toDataURL('image/jpeg',quality).split(',')[1];
  if(data.length<=1500000)return data;
 }
 throw new Error('too big');
}
window.sendFeedback=async()=>{const text=$('fbtext').value.trim(),say=s=>{$('fbsay').textContent=s};
 if(!text)return say('Write a few words first.');
 $('fbsend').disabled=true;say('Sending…');
 let shot='';
 try{if($('fbshot').files[0])shot=await shrink($('fbshot').files[0])}catch{$('fbsend').disabled=false;return say('That picture couldn’t be read. Try another, or remove it.')}
 const r=await Shell.fetch('/api/feedback',{method:'POST',headers:window.appHeaders(),body:JSON.stringify({text,lang:Shell.lang,shot})}).catch(()=>null);
 $('fbsend').disabled=false;
 if(r?.ok){$('fbform').reset();$('fbdrop').hidden=true;say('Thanks! Your feedback was sent.')}else say(r?.status===429?'Too many messages today. Try again tomorrow.':'Couldn’t send. Check your connection and try again.')};
}
