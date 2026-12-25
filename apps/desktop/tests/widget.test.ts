import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fixture} from '../src/fixtures.ts';
import {widgetPalettes,pressure,widgetSummary,mcpConfiguration} from '../src/widget-model.ts';
function luminance(hex:string){const c=hex.slice(1).match(/../g)!.map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);return .2126*c[0]!+.7152*c[1]!+.0722*c[2]!;}
function contrast(a:string,b:string){const values=[luminance(a),luminance(b)].sort((x,y)=>y-x);return (values[0]!+.05)/(values[1]!+.05);}
test('every widget foreground passes text contrast before palette acceptance',()=>{
  for(const [theme,p] of Object.entries(widgetPalettes))for(const bg of [p.surface,p.card]){
    for(const key of ['text','muted','accent','cpu','gpu','warning','critical'] as const){const value=contrast(p[key],bg);assert.ok(value>=4.5,`${theme} ${key} on ${bg}: ${value}`);console.log(`contrast ${theme} ${key} ${bg}: ${value.toFixed(2)}:1`);}
    assert.ok(contrast(p.border,bg)>=3,`${theme} control border`);
  }
  for(const p of Object.values(widgetPalettes))assert.ok(contrast(p['on-accent'],p.accent)>=4.5,'button label');
});
test('X-Ray palette and stylesheets contain no visible blue',()=>{
  const files=['style.css','widget.css','changes.css'].map(f=>readFileSync(new URL(`../src/${f}`,import.meta.url),'utf8'));
  files.push(readFileSync(new URL('../app-icon-power.svg',import.meta.url),'utf8'),Object.values(widgetPalettes).flatMap(p=>Object.values(p)).join(' '));
  for(const hex of files.join(' ').match(/#[0-9a-f]{6}\b/gi)??[]){
    const [r,g,b]=hex.slice(1).match(/../g)!.map(v=>parseInt(v,16)) as [number,number,number],max=Math.max(r,g,b),min=Math.min(r,g,b);
    if(max-min<24)continue; // neutre : graphite, titane, ivoire
    const hue=max===r?((g-b)/(max-min)*60+360)%360:max===g?120+(b-r)/(max-min)*60:240+(r-g)/(max-min)*60;
    assert.ok(hue<180||hue>250,`${hex} is blue (hue ${hue.toFixed(0)})`);
  }
});
test('resource pressure is bounded and not a health score or thermal threshold',()=>{
  for(const value of [null,NaN,Infinity,-1,101])assert.equal(pressure(value),'unknown');
  assert.equal(pressure(84.9),'measured');assert.equal(pressure(85),'elevated');assert.equal(pressure(95),'high');
  const s=fixture(1);s.cpu.temperature_c.value=110;s.cpu.temperature_c.availability='available';
  assert.equal(widgetSummary(s,null).state,'unknown');
});
test('widget never replaces missing or stale sensors with zero',()=>{
  const s=fixture(1);s.cpu.usage.age_ms=16000;
  const m=widgetSummary(s,null);assert.equal(m.cpu,null);assert.equal(m.temperature,null);assert.equal(m.gpu,null);
  assert.equal(widgetSummary(null,null).ram,null);
});
test('process observations are bounded, memory-ranked and treated as text',()=>{
  const s=fixture(1);s.processes=[{name:'<script>\u0000',memory_bytes:1,cpu_availability:'stale'}, {name:'model',memory_bytes:9,cpu_percent:5,cpu_availability:'available'}];
  const p=widgetSummary(s,null).processes;assert.equal(p[0]?.name,'model');assert.equal(p[1]?.name,'<script>');assert.equal(p[1]?.cpu,null);
  assert.equal((s.processes[0] as any).name,'<script>\u0000');
});
test('MCP setup is config data, excludes process opt-in and rejects injected paths',()=>{
  const path='/opt/System Pulse/systempulse-mcp';
  const c=JSON.parse(mcpConfiguration('claude',path));assert.deepEqual(c.mcpServers.systempulse,{command:path,args:[]});
  assert.match(mcpConfiguration('codex',path),/^\[mcp_servers.systempulse\]/);
  assert.ok(!mcpConfiguration('codex',path).includes('share-processes'));
  for(const value of ['relative','/tmp/a\ncommand="bad"','/tmp/\u0000'])assert.throws(()=>mcpConfiguration('codex',value));
});
test('Windows MCP paths preserve spaces, accents and UNC shares without shell quoting',()=>{
  for(const path of ['C:\\Users\\Élodie Ami\\SystemPulse\\systempulse-mcp.exe','\\\\server\\share\\System Pulse\\systempulse-mcp.exe']){
    assert.equal(JSON.parse(mcpConfiguration('claude',path)).mcpServers.systempulse.command,path);
    const command=mcpConfiguration('codex',path).split('\n')[1]!.slice('command = '.length);
    assert.equal(JSON.parse(command),path);
  }
  for(const path of ['C:relative.exe','\\relative.exe','\\\\server','\\\\server\\'])assert.throws(()=>mcpConfiguration('codex',path));
});
