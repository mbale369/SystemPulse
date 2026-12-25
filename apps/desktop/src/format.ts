import type {Language} from './i18n.ts';

export function number(value:number,language:Language,digits:number):string {
  return new Intl.NumberFormat(language,{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(value);
}
/** Une valeur absente reste « — », jamais zéro. `space` : espace insécable avant l'unité. */
export function format(value:number|null,language:Language,unit='%',digits=1):string {
  if(value===null||!Number.isFinite(value))return '—';
  const space=unit==='%'&&language==='en'?'':'\u00a0';
  return `${number(value,language,digits)}${space}${unit}`;
}
export function formatBytes(value:number|null,language:Language,perSecond=false):string {
  if(value===null||!Number.isFinite(value)||value<0)return '—';
  const units=language==='fr'?['o','Kio','Mio','Gio','Tio']:['B','KiB','MiB','GiB','TiB'];
  let index=0,scaled=value;
  while(scaled>=1024&&index<units.length-1){scaled/=1024;index++;}
  return format(scaled,language,units[index]+(perSecond?'/s':''),index===0||scaled>=100?0:1);
}
export function formatDuration(ms:number):string {
  const seconds=Math.floor(ms/1000),minutes=Math.floor(seconds/60),hours=Math.floor(minutes/60);
  return hours?`${hours} h ${minutes%60} min`:minutes?`${minutes} min ${seconds%60} s`:`${seconds} s`;
}
export function formatTime(seconds:number,language:Language):string {
  return new Intl.DateTimeFormat(language,{hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(seconds*1000);
}
