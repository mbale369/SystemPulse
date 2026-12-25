import {test} from 'node:test';
import assert from 'node:assert/strict';
import {format,formatBytes,formatDuration} from '../src/format.ts';
import {alertText,missingText} from '../src/alert-text.ts';
import {sortProcesses,type Alert} from '../src/model.ts';

const alert=(id:string):Alert=>({id,state:'warning',title:'Titre moteur',observed:91.7,threshold:90,unit:'percent',duration_ms:95000,evidence:'Preuve moteur',consequence:'c',recommendation:'r',action_risk:'',reversible:true,confidence:'',acknowledged:false});
test('numbers follow the language and a missing value is never zero',()=>{
  assert.equal(format(39,'fr'),'39,0\u00a0%');assert.equal(format(39,'en'),'39.0%');
  assert.equal(formatBytes(30.7*1024**2,'fr'),'30,7\u00a0Mio');assert.equal(formatBytes(0,'en'),'0\u00a0B');
  for(const value of [null,NaN,Infinity]){assert.equal(format(value,'fr'),'—');assert.equal(formatBytes(value,'fr'),'—');}
  assert.equal(formatDuration(95000),'1 min 35 s');
});
test('known alerts are translated and unknown ones keep the engine text',()=>{
  assert.equal(alertText(alert('memory_pressure'),'en').title,'Memory almost full');
  assert.match(alertText(alert('memory_pressure'),'fr').evidence,/91,7.*seuil.*90.*1 min 35 s/);
  for(const id of ['future_rule','toString','__proto__']){assert.equal(alertText(alert(id),'en').title,'Titre moteur');assert.equal(missingText(id,'en'),id);}
});
test('processes are sorted before the display limit and unmeasured CPU goes last',()=>{
  const list=[{name:'b',cpu_percent:5,cpu_availability:'available',memory_bytes:1},{name:'a',cpu_percent:99,cpu_availability:'stale',memory_bytes:9}];
  assert.deepEqual(sortProcesses(list,'cpu_percent',true).map(p=>p.name),['b','a']);
  assert.deepEqual(sortProcesses(list,'memory_bytes',true).map(p=>p.name),['a','b']);
  assert.deepEqual(sortProcesses(list,'name',false).map(p=>p.name),['a','b']);
});
