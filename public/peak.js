// Peak windows in Singapore minutes of the day. Sources: LTA DataMall guide v6.11 (bus AM 0630-0830, PM 1700-1900)
// and LTA's rail page (train AM 7-9am). LTA gives no evening window for trains, so the bus one is used for both.
// Holidays: Ministry of Manpower. Add 2028 when it is announced.
{
const BUS=[[390,510],[1020,1140]],TRAIN=[[420,540],[1020,1140]],LAST_YEAR=2027;
const HOLIDAYS=new Set(['2026-12-25','2027-01-01','2027-02-06','2027-02-07','2027-02-08','2027-03-10','2027-03-26','2027-05-01','2027-05-17','2027-05-20','2027-08-09','2027-10-28','2027-12-25']);
const DAY=864e5,SGT=8*36e5;
// legs -> {rides:[peak transit legs], holidaysKnown}. A ride counts if any part of it is inside a window.
Trip.peak=legs=>{
 let holidaysKnown=true;
 const rides=legs.filter(l=>{
  if(l.mode!=='TRANSIT')return false;
  for(let d=Math.floor((l.departMs+SGT)/DAY);d*DAY-SGT<=l.arriveMs;d++){
   const day=new Date(d*DAY),w=day.getUTCDay();
   if(day.getUTCFullYear()>LAST_YEAR)holidaysKnown=false;
   if(w===0||w===6||HOLIDAYS.has(day.toISOString().slice(0,10)))continue;
   const t0=d*DAY-SGT;
   if((l.vehicle==='BUS'?BUS:TRAIN).some(([a,b])=>l.departMs<t0+b*6e4&&l.arriveMs>t0+a*6e4))return true;
  }
  return false});
 return{rides,holidaysKnown};
};
}
