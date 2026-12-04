import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function flags(config,dev=false,url='https://yab.example/?winter=1&server=1'){
  const source=readFileSync(new URL('./winterEvent.js',import.meta.url),'utf8')
    .replaceAll('import.meta.env?.DEV===true',String(dev)).replaceAll('export const','const');
  const context={window:{__YAB_CONFIG__:config},location:new URL(url),URLSearchParams};
  vm.runInNewContext(source+';globalThis.result={WINTER_EVENT,WINTER_API,WINTER_SERVER_PREVIEW,WINTER_PREVIEW};',context);
  return context.result;
}
test('server flags enable production winter and switch it off without a preview bypass',()=>{
  const on=flags({winter_event:true});assert.equal(on.WINTER_EVENT,true);assert.equal(on.WINTER_API,true);assert.equal(on.WINTER_SERVER_PREVIEW,false);
  const off=flags({winter_event:false},false,'https://yab.example/studio-live-preview.html?winter=1&server=1');
  assert.equal(off.WINTER_EVENT,false);assert.equal(off.WINTER_API,false);
  assert.equal(flags(undefined).WINTER_EVENT,false);
});
test('local mock and isolated API remain separate',()=>{
  assert.equal(flags(undefined,true,'http://127.0.0.1:5190/studio-live-preview.html?winter=1').WINTER_API,false);
  assert.equal(flags(undefined,true,'http://127.0.0.1:5190/studio-live-preview.html?winter=1&server=1').WINTER_SERVER_PREVIEW,true);
});
test('production JSON, photo upload and photo preview use same-origin Telegram authentication',async()=>{
  const calls=[];
  const source=readFileSync(new URL('./winterClient.js',import.meta.url),'utf8')
    .replace(/^import .*;\r?$/gm,'').replaceAll('import.meta.env.DEV','false').replaceAll('export async function','async function').replaceAll('export function','function');
  const context={WINTER_SERVER_PREVIEW:false,WINTER_TEST_USER:'910001',tg:{initData:'signed-telegram-data'},
    AbortController,setTimeout,clearTimeout,URLSearchParams,
    fetch:async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>({photo_id:'photo'}),blob:async()=>({image:true})};}};
  vm.runInNewContext(source+';globalThis.client={winterRequest,winterUploadPhoto,winterPhotoBlob};',context);
  await context.client.winterRequest('/bonus/open',{});
  await context.client.winterUploadPhoto({type:'image/jpeg'});
  await context.client.winterPhotoBlob('private-photo');
  assert.deepEqual(calls.map(call=>call.url),['/api/winter/bonus/open','/api/winter/photos','/api/winter/photos/private-photo']);
  for(const call of calls){assert.equal(call.options.headers['X-Init-Data'],'signed-telegram-data');assert.equal(call.options.headers['X-Winter-Test-User'],undefined);}
});
test('winter locks theme changes without erasing saved preferences or blocking game controls',()=>{
  let stored=JSON.stringify({baseTheme:'light',gameScale:100});
  const source=readFileSync(new URL('./preferences.js',import.meta.url),'utf8')
    .replace(/^import .*;\r?$/gm,'').replaceAll('export const','const').replaceAll('export function','function');
  const context={WINTER_EVENT:true,window:{addEventListener(){}},localStorage:{getItem:()=>stored,setItem:(_,value)=>{stored=value;}}};
  vm.runInNewContext(source+';globalThis.preferences={getPreferences,setPreference};',context);
  context.preferences.setPreference('baseTheme','dark');
  assert.equal(context.preferences.getPreferences().baseTheme,'light');
  context.preferences.setPreference('gameScale',75);
  assert.equal(JSON.parse(stored).baseTheme,'light');assert.equal(JSON.parse(stored).gameScale,75);
});
