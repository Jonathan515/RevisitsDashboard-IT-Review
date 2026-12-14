const change = new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'});

export function compareMetric(current,previous) {
  if(!Number.isFinite(current)||!Number.isFinite(previous)) return {direction:'missing',label:'No comparison'};
  if(current===previous) return {direction:'flat',label:'0%',delta:0};
  if(previous===0) return {direction:'missing',label:'Zero baseline'};
  const delta=(current-previous)/Math.abs(previous);
  return {direction:delta>0?'up':'down',label:change.format(delta),delta};
}
