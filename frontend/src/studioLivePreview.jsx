import {createRoot} from 'react-dom/client';
import {StoreProvider} from './store';
import App from './App';
import {installStudioPreview} from './studioPreviewData';
import './styles.css';
import {WINTER_PREVIEW} from './winterEvent';
if(!import.meta.env.DEV||location.port!=='5190')throw Error('Изолированный стенд студии запускается на порту 5190');
const serverFetch=window.fetch.bind(window);
installStudioPreview('registration','dark');
const demoFetch=window.fetch.bind(window);
const previewImages={};
const fishingBaitCasts=new Set();
window.fetch=(input,options={})=>{
 const url=new URL(typeof input==='string'?input:input.url,location.href);
 if(WINTER_PREVIEW&&url.origin==='http://127.0.0.1:8094'&&url.pathname.startsWith('/api/winter'))return serverFetch(input,options);
 if(WINTER_PREVIEW)return demoFetch(input,options);
 if(url.pathname==='/api/bekovich/fishing-bait'){
  if(options.method==='POST'){
   const id=JSON.parse(options.body).request_id;
   if(fishingBaitCasts.size>=6&&!fishingBaitCasts.has(id))return Promise.resolve(Response.json({detail:'Лунная наживка закончилась'},{status:409}));
   fishingBaitCasts.add(id);
  }
  return Promise.resolve(Response.json({remaining:6-fishingBaitCasts.size}));
 }
 const mediaPath='/api/me/profile-media';
 if(url.pathname===mediaPath)return Promise.resolve(Response.json({images:previewImages,enabled:true}));
 if(url.pathname.startsWith(mediaPath+'/')){
  const kind=url.pathname.slice(mediaPath.length+1);
  if(kind==='avatar'||kind==='banner'){
   const previous=previewImages[kind];
   if(previous)URL.revokeObjectURL(previous);
   const next=options.method==='POST'?URL.createObjectURL(options.body):null;
   if(next)previewImages[kind]=next;
   else delete previewImages[kind];
   return Promise.resolve(Response.json({url:next}));
  }
 }
 const realTestApi=['/api/bekovich','/api/gacha','/api/discs','/api/disc-play','/api/shop','/api/garden','/api/yaabik'].some(prefix=>url.pathname===prefix||url.pathname.startsWith(prefix+'/'))||url.pathname==='/api/community/chat'||url.pathname.startsWith('/api/community/chat/')||url.pathname==='/api/me'||url.pathname==='/api/me/theme';
 return realTestApi?serverFetch(input,options):demoFetch(input,options);
};
const root=import.meta.hot?.data.root||createRoot(document.getElementById('app'));
if(import.meta.hot)import.meta.hot.data.root=root;
root.render(<StoreProvider><div style={{flex:'none',padding:'5px 12px',font:'10px Arial',textAlign:'center',background:'#27352e',color:'#c4d8c8'}}>ЛОКАЛЬНЫЙ СТЕНД · ТЕСТОВАЯ БАЗА · остальные разделы — демо</div><App/></StoreProvider>);
