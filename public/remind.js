// The stop alert: a banner about one stop before yours, even with the phone locked. A server sends it at a booked time,
// and the words stay here for public/sw.js to show. While the app is open the time follows your position.
// When to ring: one stop's worth of time before you arrive, between one and three minutes.
Trip.remindAt=(reach,takes,stops)=>reach-Math.min(18e4,Math.max(6e4,takes*1000/Math.max(stops,1)));
// Keeps at most one alert booked. `book` gives a ticket, `cancel` takes it back.
Trip.reminder=({load,save,book,cancel,note})=>{
 let now_=load();
 const set=x=>{now_=x;save(x)};
 const drop=()=>{const old=now_;if(!old)return;set(null);note(null);if(old.id)cancel({id:old.id,mac:old.mac})};
 return{
  get booked(){return now_},drop,
  async want(leg,key,at,words,now){
   const old=now_,same=old?.key===key;
   if(at-now<2e4){
    // Too close to book. An alert left for later than this would ring after you're off.
    if(old&&(!same||old.at-at>6e4))drop();return}
   // Small changes are left alone, and one ride books a dozen times at most.
   if(same&&(Math.abs(at-old.at)<=6e4||now-old.made<45e3||old.n>=12))return;
   if(old?.id)cancel({id:old.id,mac:old.mac});
   const mine={leg,key,at,made:now,n:same?old.n+1:1};set(mine);
   const ticket=await Promise.resolve().then(()=>{note(words);return book(Math.round((at-now)/1000))}).catch(()=>null);
   // Overtaken while it was being booked.
   if(now_!==mine){if(ticket)cancel(ticket);return}
   if(ticket)set({...mine,id:ticket.id,mac:ticket.mac});else set({...mine,at:0});
  },
 };
};
