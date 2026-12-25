import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import './style.css';
import './changes.css';
import iconUrl from '../app-icon-power.svg';
import {invoke} from '@tauri-apps/api/core';
import {configure,demoMode,snapshot,health} from './backend';
import {HISTORY_LIMIT,pushHistory,type Point,type Snapshot,type HealthReport} from './model';
import {messages,navigation,type Key,type Page} from './i18n';
import {loadPreferences,savePreferences,resolveLanguage,resolveTheme} from './preferences';
import {button,el,icon,panel,renderOverview,renderProcesses,renderDiagnostics} from './view';
import {format,formatTime} from './format';
import {applyTheme,palettes} from './theme';
import {mountWidget} from './widget';
import {renderAgentSetup,type AgentPreparation} from './agent-setup';
import {MeasurementChanges,decorateChanges,changeText,type ChangeFrame} from './measurement-changes';
import {soundEnabled,saveSound,SubtleAudio} from './subtle-audio';

if(new URLSearchParams(location.search).get('widget')==='1')mountWidget();
else mountDashboard();

function mountDashboard():void {
  const app=document.querySelector<HTMLDivElement>('#app');
  if(!app)throw new Error('Missing application root');
  let preferences=loadPreferences();
  try{preferences=loadPreferences(localStorage);}catch{/* Storage may be unavailable. */}
  const systemAppearance=window.matchMedia('(prefers-color-scheme: dark)');
  const systemLanguages=()=>navigator.languages.length?navigator.languages:[navigator.language];
  let language=resolveLanguage(preferences.language,systemLanguages()),theme=resolveTheme(preferences.theme,systemAppearance.matches),profile='balanced';
  let page:Page='overview',data:Snapshot|null=null,report:HealthReport|null=null;
  let state:'connecting'|'live'|'error'='connecting',notice:Key|null=null;
  let stopped=false,timer:ReturnType<typeof setTimeout>|undefined,failures=0;
  const history:Point[]=[],changes=new MeasurementChanges();
  let changeFrame:ChangeFrame={trends:new Map(),events:[],audible:false};
  let sounds=true;try{sounds=soundEnabled(localStorage);}catch{/* default */}
  const soundPreview=new SubtleAudio(),agentPreparation:AgentPreparation={enabled:false,client:'codex'};
  let chart:uPlot|null=null,observer:ResizeObserver|null=null,updateLegend=()=>{};
  const nav=el('nav'),content=el('main'),status=el('span','collector-state'),changeFeed=el('aside','change-feed'),errorBox=el('p','notice');
  content.id='content';content.tabIndex=-1;
  for(const node of [status,changeFeed,errorBox])node.setAttribute('role','status');
  const t=(key:Key):string=>messages[language][key];

  function drawShell():void {
    document.documentElement.lang=language;applyTheme(theme);app!.replaceChildren();
    const sidebar=el('aside','sidebar'),brand=el('div','brand'),mark=el('img');mark.src=iconUrl;mark.alt='';
    brand.append(mark,el('strong','','SystemPulse'));nav.replaceChildren();nav.setAttribute('aria-label',language==='fr'?'Navigation principale':'Main navigation');
    for(const key of navigation){
      const item=button('','nav-item');item.append(icon(key),el('span','',t(key)));item.dataset.page=key;
      item.setAttribute('aria-current',page===key?'page':'false');item.addEventListener('click',()=>navigate(key));nav.append(item);
    }
    sidebar.append(brand,nav,el('p','local-note',t('local')));
    const workspace=el('div','workspace'),header=el('header','topbar'),capsule=button(t('capsule'),'button secondary');
    capsule.addEventListener('click',()=>{if(demoMode)location.href='/?widget=1';else void invoke('show_widget').catch(()=>fail());});
    header.append(status,capsule);workspace.append(header,errorBox,changeFeed,content);app!.append(sidebar,workspace);
    render(true);
  }
  function navigate(next:Page):void {
    page=next;for(const item of nav.querySelectorAll<HTMLElement>('[data-page]'))item.setAttribute('aria-current',item.dataset.page===next?'page':'false');
    const active=nav.querySelector<HTMLElement>(`[data-page="${next}"]`);active?.focus();active?.scrollIntoView({block:'nearest',inline:'nearest'});
    render(true);window.scrollTo(0,0);
  }
  function fail():void {notice='error';refreshStatus();}
  /** Zones permanentes : elles changent sans reconstruire l'écran en cours d'utilisation. */
  function refreshStatus():void {
    status.textContent=state==='live'?`${t('live')} · ${t('latest')} ${data?formatTime(data.timestamp_ms/1000,language):'—'}`:t(state==='error'?'error':'connecting');
    // Une annonce vocale toutes les 3 s serait inutilisable : seul un changement d'état est annoncé.
    status.setAttribute('aria-live',state==='live'?'off':'polite');status.dataset.state=state;
    errorBox.hidden=notice===null&&state!=='error';errorBox.textContent=errorBox.hidden?'':t('error');
    const message=changeText(changeFrame,language);if(changeFeed.textContent!==message)changeFeed.textContent=message;
  }
  function destroyChart():void {chart?.destroy();chart=null;observer?.disconnect();observer=null;updateLegend=()=>{};}
  function points():uPlot.AlignedData {return [history.map(p=>p.timestamp/1000),history.map(p=>p.cpu),history.map(p=>p.memory)];}
  function drawChart():void {
    const host=content.querySelector<HTMLElement>('.chart-host');if(!host)return;
    if(chart){chart.setData(points());updateLegend();return;}
    host.replaceChildren();
    if(history.length<2){host.append(el('p','muted',t('emptyHistory')));return;}
    const colors=palettes[theme],legend=el('div','chart-legend'),plot=el('div','chart-plot');
    const values=[[t('time'),''],[t('cpu'),'cpu'],[t('memory'),'ram']].map(([name,kind])=>{const item=el('span',kind),value=el('strong');item.append(`${name} `,value);legend.append(item);return value;});
    host.append(legend,plot);
    const axis={stroke:colors.muted,ticks:{stroke:colors.line},font:'12px system-ui'};
    chart=new uPlot({width:Math.max(220,plot.clientWidth),height:230,scales:{x:{time:true},y:{range:[0,100]}},legend:{show:false},
      cursor:{y:false,points:{size:8}},hooks:{setCursor:[()=>updateLegend()]},
      series:[{},{label:t('cpu'),stroke:colors.cpu,width:2,dash:[7,4],points:{show:false}},{label:t('memory'),stroke:colors.accent,width:2.5,points:{show:false}}],
      axes:[{...axis,space:90,grid:{show:false},values:(_u,ticks)=>ticks.map(v=>formatTime(v,language))},{...axis,size:58,grid:{stroke:colors.line},values:(_u,ticks)=>ticks.map(v=>format(v,language,'%',0))}],
    },points(),plot);
    updateLegend=()=>{
      const point=history[chart?.cursor.idx??history.length-1]??history.at(-1);if(!point)return;
      values[0]!.textContent=formatTime(point.timestamp/1000,language);values[1]!.textContent=format(point.cpu,language);values[2]!.textContent=format(point.memory,language);
    };
    updateLegend();observer=new ResizeObserver(()=>chart?.setSize({width:Math.max(220,plot.clientWidth),height:230}));observer.observe(plot);
  }
  /** `full` reconstruit tout ; sinon seules les mesures changent (focus, recherche et survol conservés). */
  function render(full:boolean):void {
    refreshStatus();
    if(!full&&page==='processes'){content.querySelector('.panel')?.dispatchEvent(new Event('systempulse:refresh'));return;}
    if(!full&&(page==='settings'||page==='ai'))return;
    if(!full&&page==='history'){drawChart();return;}
    const focused=content.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.focus:undefined;
    const kept=!full&&chart?content.querySelector('.chart-host'):null;if(!kept)destroyChart();
    const intro=el('div','intro');intro.append(el('h1','',page==='overview'?t('title'):t(page)),el('p','muted',t(`${page}Hint`)));
    const next:HTMLElement[]=[intro];if(demoMode)next.push(el('p','notice',t('demo')));
    if(page==='overview')next.push(renderOverview(data,report,language,()=>navigate('diagnostics')));
    else if(page==='processes')next.push(renderProcesses(language,()=>data,root=>decorateChanges(root,changeFrame,language)));
    else if(page==='diagnostics')next.push(renderDiagnostics(report,language));
    else if(page==='ai')next.push(renderAgentSetup(language,agentPreparation));
    else if(page==='history')next.push(renderHistory());
    else next.push(renderSettings());
    content.replaceChildren(...next);
    if(kept)content.querySelector('.chart-host')?.replaceWith(kept);
    drawChart();if(page!=='processes')decorateChanges(content,changeFrame,language);
    if(focused)content.querySelector<HTMLElement>(`[data-focus="${focused}"]`)?.focus({preventScroll:true});
  }
  function renderHistory():HTMLElement {
    const activity=panel(t('activity'),t('activityHint'));activity.append(el('div','chart-host'));
    const exported=panel(t('export'),t('exportHint')),actions=el('div','actions'),download=button(t('download')),clear=button(t('clear'),'button secondary');
    download.addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({schema:1,source:demoMode?'demo':'local',points:history.slice(-HISTORY_LIMIT)},null,2)],{type:'application/json'}));const anchor=el('a');anchor.href=url;anchor.download='systempulse-session.json';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
    clear.dataset.focus='clear';clear.addEventListener('click',()=>{if(window.confirm(t('clearConfirm'))){history.length=0;render(true);}});
    actions.append(download,clear);exported.append(actions);const body=el('div','dashboard');body.append(activity,exported);return body;
  }
  function renderSettings():HTMLElement {
    const body=el('div','dashboard');
    const select=(key:Key,options:[string,string][],value:string,change:(input:HTMLSelectElement)=>void):HTMLElement=>{
      const label=el('label','setting'),input=el('select');label.append(el('span','',t(key)),input);
      input.dataset.focus=key;input.setAttribute('aria-label',t(key));
      for(const [v,text] of options){const option=el('option','',text);option.value=v;input.append(option);}
      input.value=value;input.addEventListener('change',()=>change(input));return label;
    };
    // « Système » indique toujours la valeur réellement reçue de l'ordinateur.
    const systemTheme=t(resolveTheme('system',systemAppearance.matches)),systemLanguage=resolveLanguage('system',systemLanguages())==='fr'?'Français':'English';
    const display=panel(t('appearance')),grid=el('div','settings-grid');
    grid.append(
      select('theme',[['system',`${t('system')} (${systemTheme})`],['dark',t('dark')],['light',t('light')]],preferences.theme,input=>{preferences.theme=input.value==='dark'||input.value==='light'?input.value:'system';save();applyPreferences(true);}),
      select('language',[['system',`${t('system')} (${systemLanguage})`],['fr','Français'],['en','English']],preferences.language,input=>{preferences.language=input.value==='en'||input.value==='fr'?input.value:'system';save();applyPreferences(true);}));
    display.append(grid,el('p','muted',t('languageHint')));
    const collection=panel(t('collection'));
    collection.append(select('profile',[['eco',t('eco')],['balanced',t('balanced')],['detailed',t('detailed')]],profile,input=>{const value=input.value;void configure(value).then(()=>{profile=value;}).catch(()=>{input.value=profile;fail();});}),el('p','muted',t('profileHint')));
    const audio=panel(t('sounds')),label=el('label','switch'),toggle=el('input'),test=button(t('soundTest'),'button secondary');
    toggle.type='checkbox';toggle.checked=sounds;toggle.dataset.soundControl='true';toggle.dataset.focus='sound';
    toggle.addEventListener('change',()=>{sounds=toggle.checked;try{saveSound(sounds,localStorage);}catch{/* session only */}if(!sounds)soundPreview.mute();});
    label.append(toggle,el('span','',t('soundSwitch')));
    test.addEventListener('click',()=>{void soundPreview.unlock().then(ok=>{if(ok)soundPreview.play(true,performance.now(),true);else test.textContent=t('soundMissing');});});
    audio.append(label,el('p','muted',t('soundHint')),test);
    body.append(display,collection,audio);return body;
  }
  function save():void {try{savePreferences(preferences,localStorage);}catch{/* Preferences remain in memory. */}}
  function applyPreferences(force=false):void {
    const nextLanguage=resolveLanguage(preferences.language,systemLanguages()),nextTheme=resolveTheme(preferences.theme,systemAppearance.matches);
    if(!force&&nextLanguage===language&&nextTheme===theme){if(page==='settings')render(true);return;}
    const focused=content.contains(document.activeElement)?(document.activeElement as HTMLElement).dataset.focus:undefined;
    language=nextLanguage;theme=nextTheme;drawShell();
    if(focused)content.querySelector<HTMLElement>(`[data-focus="${focused}"]`)?.focus();
  }
  const onSystemPreferenceChange=()=>applyPreferences();
  const onSoundStorage=()=>{try{sounds=soundEnabled(localStorage);}catch{/* keep */}const input=content.querySelector<HTMLInputElement>('[data-sound-control]');if(input)input.checked=sounds;if(!sounds)soundPreview.mute();};
  window.addEventListener('storage',onSoundStorage);
  window.addEventListener('languagechange',onSystemPreferenceChange);
  systemAppearance.addEventListener('change',onSystemPreferenceChange);
  async function poll():Promise<void> {
    if(stopped)return;
    try{
      const next=await snapshot(),diagnostics=await health();if(stopped)return;
      data=next;report=diagnostics;changeFrame=changes.sample(next,diagnostics,performance.now());pushHistory(history,next);state='live';notice=null;failures=0;
    }catch{
      if(stopped)return;
      data=null;report=null;changeFrame=changes.sample(null,null,performance.now());state='error';failures=Math.min(failures+1,5);
    }
    render(false);
    const interval=profile==='eco'?5000:profile==='detailed'?2000:3000;
    if(!stopped)timer=setTimeout(()=>{void poll();},Math.min(30000,interval*2**failures));
  }
  window.addEventListener('pagehide',()=>{stopped=true;clearTimeout(timer);soundPreview.close();destroyChart();window.removeEventListener('storage',onSoundStorage);window.removeEventListener('languagechange',onSystemPreferenceChange);systemAppearance.removeEventListener('change',onSystemPreferenceChange);},{once:true});
  drawShell();void poll();
}
