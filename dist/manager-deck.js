import {compareMetric} from './monthly-change.js';

let library;
function loadPowerPoint() {
  library ??= import('https://cdn.jsdelivr.net/npm/pptxgenjs@4.0.1/+esm')
    .then(({default:PowerPoint})=>{
      if(typeof PowerPoint!=='function') throw new Error('Missing PowerPoint export library.');
      return PowerPoint;
    })
    .catch(()=>{
      library=undefined;
      throw new Error('PowerPoint export library could not load. Try again.');
    });
  return library;
}

const green='164939';
const muted='456355';
const ink='142C24';

function frame(slide,title,period) {
  slide.background={color:'F2F6F3'};
  slide.addText('RENEWAL BY ANDERSEN', {x:.55,y:.38,w:12,h:.25,fontSize:12,bold:true,color:muted,margin:0});
  slide.addText(title,{x:.55,y:.82,w:12.1,h:.65,fontSize:34,bold:true,color:green,margin:0});
  slide.addText(period,{x:.56,y:1.6,w:12,h:.3,fontSize:15,color:muted,margin:0});
  slide.addText('Source: Manager View monthly reporting',{x:.55,y:7.03,w:12,h:.22,fontSize:10,color:muted,margin:0});
}

function addTable(slide,headers,rows,widths,x) {
  const heading=headers.map(text=>({text,options:{fill:{color:green},color:'FFFFFF',bold:true}}));
  slide.addTable([heading,...rows],{
    x,y:2.22,colW:widths,rowH:.54,fontSize:14,color:ink,fill:{color:'FFFFFF'},
    border:{type:'solid',pt:.5,color:'D7E2DB'},margin:.11,autoPage:false,
  });
}

const value=(metric,record)=>Number.isFinite(record?.[metric.key])?metric.format.format(record[metric.key]):'Unavailable';
const coverage=department=>(department.current?.days??0)+' vs. '+(department.previous?.days??0);

export function createDeck(PowerPoint,{current,previous,departments,metrics}) {
  const deck=new PowerPoint();
  deck.layout='LAYOUT_WIDE';
  deck.title='Manager View · '+current;
  const period=current+' vs. '+previous;
  const issued=metrics.find(metric=>metric.key==='issued');
  const overview=deck.addSlide();
  frame(overview,'Monthly department review',period);
  addTable(overview,['Department','Issued · '+current,'Issued · '+previous,'Change','Reporting days'],
    departments.map(department=>[
      department.name,value(issued,department.current),value(issued,department.previous),
      compareMetric(department.current?.issued,department.previous?.issued).label,coverage(department),
    ]),[2.45,2.6,2.6,2.15,2.4],.55);
  overview.addText('Reporting days are shown for the latest month and prior month, in that order.',
    {x:.55,y:5.15,w:12.1,h:.35,color:muted,fontSize:13,margin:0});
  for(const department of departments) {
    const slide=deck.addSlide();
    frame(slide,department.name,period+'  ·  '+coverage(department)+' reporting days');
    addTable(slide,['Metric',current,previous,'Change'],metrics.map(metric=>[
      metric.name,value(metric,department.current),value(metric,department.previous),
      compareMetric(department.current?.[metric.key],department.previous?.[metric.key]).label,
    ]),[4.2,2.7,2.7,2.6],.55);
  }
  return deck;
}

export async function downloadDeck(data) {
  const PowerPoint=await loadPowerPoint();
  await createDeck(PowerPoint,data).writeFile({fileName:'manager-review-'+data.month+'.pptx'});
}
