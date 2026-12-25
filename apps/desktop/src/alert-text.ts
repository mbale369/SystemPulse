import {safeText,type Alert} from './model.ts';
import {format,formatDuration} from './format.ts';
import type {Language} from './i18n.ts';

interface RuleText {title:string;consequence:string;advice:string}
/** Traductions des cinq règles du moteur Rust. Une règle inconnue garde le texte du moteur. */
const rules:Record<Language,Record<string,RuleText>>={
  fr:{
    cpu_sustained:{title:'Processeur très chargé',consequence:'La machine peut être moins réactive et la batterie durer moins longtemps.',advice:'Repérez les tâches en cours et reportez celles qui ne sont pas urgentes.'},
    memory_pressure:{title:'Mémoire presque pleine',consequence:'La machine peut ralentir. Ce taux seul ne prouve pas un manque de mémoire.',advice:'Enregistrez votre travail, puis fermez vous-même les applications les plus gourmandes.'},
    swap_usage:{title:'Swap très utilisé',consequence:'La machine peut ralentir si elle échange beaucoup de données avec le disque.',advice:'Surveillez la mémoire et le swap avant de réduire la charge.'},
    storage_capacity:{title:'Disque presque plein',consequence:'Des enregistrements ou des mises à jour peuvent échouer.',advice:'Sauvegardez vos données, puis libérez de l’espace.'},
    cpu_temperature:{title:'Température du processeur élevée',consequence:'Le processeur peut ralentir pour se protéger. Cela ne prouve pas une panne.',advice:'Vérifiez la ventilation et les limites données par le fabricant.'},
  },
  en:{
    cpu_sustained:{title:'Processor under heavy load',consequence:'The machine may respond more slowly and battery life may drop.',advice:'Identify running tasks and postpone the ones that can wait.'},
    memory_pressure:{title:'Memory almost full',consequence:'The machine may slow down. This level alone does not prove a memory shortage.',advice:'Save your work, then close the most demanding applications yourself.'},
    swap_usage:{title:'Swap heavily used',consequence:'The machine may slow down if it moves a lot of data to and from the disk.',advice:'Watch memory and swap before reducing the load.'},
    storage_capacity:{title:'Disk almost full',consequence:'Saving files or installing updates may fail.',advice:'Back up your data, then free some space.'},
    cpu_temperature:{title:'High processor temperature',consequence:'The processor may slow down to protect itself. This does not prove a fault.',advice:'Check ventilation and the manufacturer’s limits.'},
  },
};
export function alertText(alert:Alert,language:Language):RuleText&{evidence:string} {
  const known=Object.hasOwn(rules[language],alert.id)?rules[language][alert.id]:undefined;
  const text=known??{title:safeText(alert.title),consequence:safeText(alert.consequence,500),advice:safeText(alert.recommendation,500)};
  if(!known)return {...text,evidence:safeText(alert.evidence,500)};
  const unit=alert.unit==='celsius'?'°C':'%',fr=language==='fr';
  const parts=[`${fr?'Mesuré':'Measured'}: ${format(alert.observed,language,unit)}`,`${fr?'seuil':'threshold'}: ${format(alert.threshold,language,unit,0)}`];
  if(alert.duration_ms>=1000)parts.push(`${fr?'depuis':'for'} ${formatDuration(alert.duration_ms)}`);
  return {...text,evidence:(fr?parts.map(p=>p.replace(': ','\u00a0: ')):parts).join(' · ')};
}
const measures:Record<Language,Record<string,string>>={
  fr:{cpu_sustained:'processeur',memory_pressure:'mémoire',swap_usage:'swap',storage_capacity:'stockage',cpu_temperature:'température du processeur'},
  en:{cpu_sustained:'processor',memory_pressure:'memory',swap_usage:'swap',storage_capacity:'storage',cpu_temperature:'processor temperature'},
};
export function missingText(id:string,language:Language):string {
  return Object.hasOwn(measures[language],id)?measures[language][id]!:safeText(id,500);
}
