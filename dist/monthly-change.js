const change = new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'});
const coverage = new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1});

export function compareMetric(current,previous,reported,days) {
  if(Number.isFinite(current)&&current===previous) return {direction:'flat',label:'0%',delta:0};
  if(!Number.isFinite(current)||!Number.isFinite(previous)||previous===0) {
    return {direction:'missing',label:coverage.format(days>0?reported/days:0)+' coverage'};
  }
  const delta=(current-previous)/Math.abs(previous);
  return {direction:delta>0?'up':'down',label:change.format(delta),delta};
}

export function monthlyChange(current,previous,key) {
  const [year,month]=(current?.month||'').split('-').map(Number);
  const days=new Date(Date.UTC(year,month,0)).getUTCDate();
  return compareMetric(current?.[key],previous?.[key],current?.days??0,days);
}
