import {available,filterProcesses,isMetric,ratio,safeText,sortProcesses,type HealthReport,type ProcessSort,type Snapshot} from './model';
import {messages,type Key,type Language} from './i18n';
import {format,formatBytes} from './format';
import {alertText,missingText} from './alert-text';

export function el<K extends keyof HTMLElementTagNameMap>(tag:K,className='',text?:string):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);node.className=className;if(text!==undefined)node.textContent=text;return node;
}
export function button(text:string,className='button'):HTMLButtonElement {
  const node=el('button',className,text);node.type='button';return node;
}
export function panel(title:string,hint?:string):HTMLElement {
  const node=el('section','panel');node.append(el('h2','',title));if(hint)node.append(el('p','muted',hint));return node;
}
const shapes:Record<string,string>={
  overview:'M4 13h4l2-6 4 11 2-5h4',processes:'M4 6h16M4 12h16M4 18h10',diagnostics:'M12 4l9 16H3zM12 10v4M12 17v.5',
  history:'M12 7v5l3 2M4 12a8 8 0 1 0 3-6M4 4v4h4',ai:'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4',
  settings:'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  normal:'M5 12l5 5 9-10',warning:'M12 4l9 16H3zM12 10v4M12 17v.5',critical:'M12 4l9 16H3zM12 10v4M12 17v.5',unknown:'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 17v.5',
};
export function icon(name:string):SVGSVGElement {
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','icon');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d',shapes[name]??shapes.unknown!);svg.append(path);return svg;
}
/** Barre décorative : la valeur est toujours écrite à côté. */
function meter(percent:number|null,kind=''):HTMLElement {
  const track=el('div',`meter ${kind}`),fill=el('span');track.setAttribute('aria-hidden','true');
  fill.style.width=`${percent===null?0:Math.min(100,Math.max(0,percent))}%`;track.append(fill);return track;
}
function reading(value:unknown):number|null {return isMetric(value)?available(value):null;}
function field(value:unknown,key:string):unknown {return value&&typeof value==='object'?(value as Record<string,unknown>)[key]:undefined;}

function card(title:string,value:string,context:string,key:string,percent?:number|null):HTMLElement {
  const node=el('section',`metric ${key}`);node.dataset.measureKey=key;
  node.append(el('h2','',title),el('p','metric-value',value));
  if(percent!==undefined)node.append(meter(percent,key));
  node.append(el('p','metric-context',context));return node;
}
function facts(rows:[string,string][]):HTMLElement {
  const list=el('dl','facts');for(const [name,value] of rows)list.append(el('dt','',name),el('dd','',value));return list;
}
const stateKeys:Record<string,Key>={normal:'stateNormal',warning:'stateWarning',critical:'stateCritical',unknown:'stateUnknown'};
export function healthBanner(report:HealthReport|null,language:Language,open?:()=>void):HTMLElement {
  const t=messages[language],state=report&&Object.hasOwn(stateKeys,report.state)?report.state:'unknown';
  const node=el('section','health'),body=el('div');node.dataset.state=state;
  const alerts=report?.alerts??[];
  body.append(el('strong','',t[stateKeys[state]!]),el('p','muted',alerts.length?alerts.map(a=>alertText(a,language).title).join(' · '):state==='normal'?t.normalHint:t.unknownHint));
  node.append(icon(state),body);
  if(open){const go=button(t.details,'button secondary');go.dataset.focus='details';go.addEventListener('click',open);node.append(go);}
  return node;
}
export function renderOverview(snapshot:Snapshot|null,report:HealthReport|null,language:Language,open:()=>void):HTMLElement {
  const t=messages[language],body=el('div','dashboard'),cards=el('div','metrics');
  const read=(pick:(s:Snapshot)=>unknown)=>snapshot?reading(pick(snapshot)):null;
  const cpu=read(s=>s.cpu.usage),used=read(s=>s.memory.used_bytes),total=read(s=>s.memory.total_bytes),temperature=read(s=>s.cpu.temperature_c);
  const swap=read(s=>s.memory.swap_used_bytes),swapTotal=read(s=>s.memory.swap_total_bytes),frequency=read(s=>s.cpu.frequency_mhz);
  const ram=snapshot?ratio(snapshot.memory.used_bytes,snapshot.memory.total_bytes):null;
  const outOf=(value:number|null,whole:number|null)=>value===null||whole===null?t.unavailable:`${formatBytes(value,language)} ${t.of} ${formatBytes(whole,language)}`;
  cards.append(
    card(t.cpu,format(cpu,language),snapshot?[`${snapshot.cpu.logical_cores} ${t.cores}`,...(frequency===null?[]:[format(frequency,language,'MHz',0)])].join(' · '):t.unavailable,'cpu',cpu),
    card(t.memory,format(ram,language),outOf(used,total),'ram',ram),
    card(t.temperature,format(temperature,language,'°C'),temperature===null?t.unavailable:t.noThreshold,'temperature'),
    card(t.swap,formatBytes(swap,language),swapTotal===0?'—':outOf(swap,swapTotal),'swap',snapshot?ratio(snapshot.memory.swap_used_bytes,snapshot.memory.swap_total_bytes):null));
  const chart=panel(t.activity,t.activityHint);chart.append(el('div','chart-host'));
  const details=el('div','detail-grid');

  const storage=panel(t.storage);
  if(!snapshot?.storage.length)storage.append(el('p','muted',t.none));
  for(const [i,disk] of (snapshot?.storage.slice(0,8)??[]).entries()){
    const size=reading(field(disk,'total_bytes')),free=reading(field(disk,'available_bytes'));
    const percent=size!==null&&free!==null&&size>0&&free<=size?(size-free)/size*100:null,row=el('div','row'),name=field(disk,'name');
    // Les volumes restent anonymes : le collecteur ne transmet pas leur chemin.
    row.append(el('strong','',typeof name==='string'?safeText(name):`${t.volume} ${i+1}`),el('span','muted',`${formatBytes(free,language)} ${t.free} ${t.of} ${formatBytes(size,language)}`));
    storage.append(row,meter(percent,percent!==null&&percent>=95?'warning':'cpu'));
  }
  const network=panel(t.network);
  network.append(facts([[t.received,formatBytes(reading(field(snapshot?.network,'receive_bytes_per_second')),language,true)],[t.sent,formatBytes(reading(field(snapshot?.network,'transmit_bytes_per_second')),language,true)]]));

  const gpu=panel(t.gpu);
  if(!snapshot?.gpu.length)gpu.append(el('p','muted',t.none));
  for(const item of snapshot?.gpu.slice(0,4)??[]){
    const load=reading(field(item,'usage'));
    gpu.append(el('h3','',safeText(field(item,'vendor'))),facts([[t.load,format(load,language)],[t.videoMemory,formatBytes(reading(field(item,'memory_bytes')),language)]]),meter(load,'gpu'));
  }
  const battery=panel(t.battery),states:Record<string,string>={charging:t.charging,discharging:t.discharging,full:t.full};
  if(!snapshot?.batteries.length)battery.append(el('p','muted',t.none));
  for(const item of snapshot?.batteries.slice(0,4)??[]){
    const charge=reading(field(item,'charge_percent')),full=reading(field(item,'full_capacity_wh')),design=reading(field(item,'design_capacity_wh'));
    const state=String(field(item,'state'));
    battery.append(facts([[t.charge,`${format(charge,language,'%',0)} · ${Object.hasOwn(states,state)?states[state]:t.unknownState}`],[t.health,full===null||design===null||design<=0?'—':format(full/design*100,language,'%',0)]]),meter(charge));
  }
  details.append(storage,network,gpu,battery);
  body.append(healthBanner(report,language,open),cards,chart,details);return body;
}
export function renderProcesses(language:Language,live:()=>Snapshot|null,afterDraw:(root:HTMLElement)=>void):HTMLElement {
  const t=messages[language],body=panel(t.processes),tools=el('div','table-tools'),input=el('input'),count=el('span','muted');
  input.type='search';input.maxLength=120;input.placeholder=t.search;input.setAttribute('aria-label',t.search);tools.append(input,count);
  const wrap=el('div','table-wrap'),table=el('table'),head=el('thead'),header=el('tr'),tbody=el('tbody'),empty=el('p','muted',t.noMatch);
  let sort:ProcessSort='cpu_percent',descending=true;
  const columns:[ProcessSort,string][]=[['name',t.name],['pid',t.pid],['cpu_percent','CPU'],['memory_bytes',t.ram]];
  const cells=columns.map(([key,title])=>{
    const cell=el('th',key==='name'?'':'number'),action=button(title,'sort');cell.scope='col';
    action.addEventListener('click',()=>{descending=sort===key?!descending:key!=='name';sort=key;draw();});
    cell.append(action);header.append(cell);return [key,cell] as const;
  });
  head.append(header);table.append(head,tbody);wrap.append(table);body.append(tools,wrap,empty);
  const draw=()=>{
    for(const [key,cell] of cells)cell.setAttribute('aria-sort',key===sort?(descending?'descending':'ascending'):'none');
    const all=live()?.processes??[],rows=filterProcesses(sortProcesses(all,sort,descending),input.value);
    tbody.replaceChildren();empty.hidden=rows.length>0;count.textContent=`${rows.length} / ${all.length} ${t.shown}`;
    for(const process of rows){
      const row=el('tr'),cpu=process.cpu_availability==='available'&&typeof process.cpu_percent==='number'?process.cpu_percent:null;
      const memory=typeof process.memory_bytes==='number'?process.memory_bytes:null;
      for(const [i,value] of [safeText(process.name),String(process.pid??'—'),format(cpu,language),formatBytes(memory,language)].entries()){
        const cell=el('td',i?'number':'',value);if(i>=2)cell.dataset.measureKey=`process:${process.pid}:${i===2?'cpu':'memory'}`;row.append(cell);
      }
      tbody.append(row);
    }
    afterDraw(body);
  };
  body.addEventListener('systempulse:refresh',draw);input.addEventListener('input',draw);draw();return body;
}
export function renderDiagnostics(report:HealthReport|null,language:Language):HTMLElement {
  const t=messages[language],body=el('div','dashboard');body.append(healthBanner(report,language));
  for(const alert of report?.alerts??[]){
    const text=alertText(alert,language),node=panel(text.title);node.classList.add('diagnostic');node.dataset.state=alert.state;
    node.append(el('p','evidence',text.evidence),el('p','muted',text.consequence),el('h3','',t.advice),el('p','',text.advice));body.append(node);
  }
  if(report?.missing_evidence.length)body.append(el('p','muted',`${t.notEvaluated} ${report.missing_evidence.map(id=>missingText(id,language)).join(', ')}.`));
  return body;
}
