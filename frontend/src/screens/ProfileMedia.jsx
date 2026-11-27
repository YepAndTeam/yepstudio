import {useEffect,useRef,useState} from 'react';
import {api} from '../api';
import {tg} from '../tg';
import StudioBadge from '../components/StudioBadge';
import {PlayerTitle} from '../components/PlayerName';
import {BADGE_STUDIES} from '../badgeStudies';
import './ProfileMedia.css';

const sizes = {avatar:[256,256],banner:[1200,400]};
const titles = {avatar:'Аватарка',banner:'Баннер'};
const endpoint = '/api/me/profile-media';

export function useProfileMedia(userId) {
  const [media,setMedia]=useState(null);
  useEffect(()=>{
    if(!userId)return;
    let active=true;
    api('/me/profile-media').then(value=>{if(active)setMedia(value);})
      .catch(error=>{if(active)setMedia({error:error.message});});
    return()=>{active=false;};
  },[userId]);
  return [media,setMedia];
}

function imageFrame(image,kind,position,zoom) {
  const [width,height]=sizes[kind];
  const scale=Math.max(width/image.naturalWidth,height/image.naturalHeight)*zoom;
  const cropWidth=width/scale,cropHeight=height/scale;
  const x=(image.naturalWidth-cropWidth)*position.x/100;
  const y=(image.naturalHeight-cropHeight)*position.y/100;
  return [x,y,cropWidth,cropHeight,0,0,width,height];
}

async function saveImage(kind,file) {
  const response=await fetch(endpoint+'/'+kind,{
    method:file?'POST':'DELETE',
    headers:{'X-Init-Data':tg?.initData||(import.meta.env.DEV?'dev':''),...(file?{'Content-Type':'image/jpeg'}:{})},
    body:file||undefined,
  });
  const data=await response.json();
  if(!response.ok)throw Error(typeof data.detail==='string'?data.detail:'Не удалось сохранить изображение');
  return data.url;
}

export default function ProfileMedia({media,onChange,onBack,avatarFallback,letter,badge,onChooseBadge}) {
  const [draft,setDraft]=useState(null),[position,setPosition]=useState({x:50,y:50});
  const [zoom,setZoom]=useState(1);
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const canvas=useRef(null);
  const selection=useRef(0);
  const drag=useRef(null);
  useEffect(()=>{
    if(!draft||!canvas.current)return;
    const context=canvas.current.getContext('2d');
    context.fillStyle='#17171b';
    context.fillRect(0,0,canvas.current.width,canvas.current.height);
    context.drawImage(draft.image,...imageFrame(draft.image,draft.kind,position,zoom));
  },[draft,position,zoom]);

  async function choose(event,kind) {
    const file=event.target.files?.[0];
    event.target.value='';
    if(!file)return;
    const id=++selection.current;
    setError('');
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10_000_000){
      setError('Выбери JPEG, PNG или WebP до 10 МБ.');
      return;
    }
    const url=URL.createObjectURL(file);
    try {
      const image=new Image();
      image.src=url;
      await image.decode();
      if(id!==selection.current)return;
      if(image.naturalWidth*image.naturalHeight>30_000_000)throw Error('У изображения слишком большое разрешение.');
      setPosition({x:50,y:50});
      setZoom(1);
      setDraft({kind,image});
    } catch(e) {
      if(id===selection.current)setError(e.message||'Не удалось открыть картинку.');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  function startDrag(event) {
    if(busy||!event.isPrimary||event.button!==0)return;
    const bounds=event.currentTarget.getBoundingClientRect();
    const [, , cropWidth,cropHeight]=imageFrame(draft.image,draft.kind,position,zoom);
    drag.current={id:event.pointerId,x:event.clientX,y:event.clientY,position,
      scaleX:cropWidth/bounds.width,scaleY:cropHeight/bounds.height,
      travelX:draft.image.naturalWidth-cropWidth,travelY:draft.image.naturalHeight-cropHeight};
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveCrop(event) {
    const start=drag.current;
    if(start?.id!==event.pointerId)return;
    const clamp=value=>Math.max(0,Math.min(100,value));
    setPosition({
      x:start.travelX>0?clamp(start.position.x-(event.clientX-start.x)*start.scaleX/start.travelX*100):50,
      y:start.travelY>0?clamp(start.position.y-(event.clientY-start.y)*start.scaleY/start.travelY*100):50,
    });
  }

  function nudge(event) {
    const steps={ArrowLeft:[5,0],ArrowRight:[-5,0],ArrowUp:[0,5],ArrowDown:[0,-5]};
    const step=steps[event.key];
    if(busy||!step)return;
    event.preventDefault();
    setPosition(previous=>({
      x:Math.max(0,Math.min(100,previous.x+step[0])),
      y:Math.max(0,Math.min(100,previous.y+step[1])),
    }));
  }

  async function submit(kind,upload) {
    setBusy(true);
    setError('');
    try {
      const file=upload?await new Promise(resolve=>canvas.current.toBlob(resolve,'image/jpeg',.86)):null;
      if(upload&&!file)throw Error('Не удалось подготовить изображение.');
      const url=await saveImage(kind,file);
      onChange(kind,url);
      setDraft(null);
    } catch(e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const images=media?.images||{};
  const avatar=images.avatar||avatarFallback;
  return <section className="profile-media-editor">
    <button className="back" onClick={onBack} disabled={busy}>‹ Профиль</button>
    <h2>Редактировать профиль</h2>
    <div className="profile-media-preview">
      {images.banner&&<img className="profile-banner" src={images.banner} crossOrigin="anonymous" alt=""/>}
      <span className="profile-media-circle">{avatar?<img src={avatar} crossOrigin="anonymous" alt=""/>:letter}</span>
    </div>
    {Object.entries(titles).map(([kind,title])=><div className="card profile-media-field" key={kind}>
      <div className="profile-media-summary">
        <span className={'profile-media-thumb media-thumb-'+kind} aria-hidden="true">
          {(images[kind]||(kind==='avatar'&&avatarFallback))?<img src={images[kind]||avatarFallback} crossOrigin="anonymous" alt=""/>:kind==='avatar'?letter:'—'}
        </span>
        <b>{title}</b>
      </div>
      <div className="profile-media-actions">
        <label className="profile-media-pick"><span>{images[kind]?'Заменить':'Выбрать фото'}</span><input type="file" aria-label={'Выбрать фото · '+title} accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={event=>void choose(event,kind)}/></label>
        {images[kind]&&<button type="button" className="profile-media-remove" aria-label={'Убрать фото · '+title} disabled={busy} onClick={()=>void submit(kind,false)}>Убрать</button>}
      </div>
    </div>)}
    <section className="card profile-title-reader">
      <h3>Считыватель титулов</h3>
      <div className="profile-reader-body">
        <span className="profile-reader-light" data-connected={Boolean(badge)} aria-hidden="true"/>
        <div className="profile-reader-slot">
          {badge?<StudioBadge badge={badge} compact/>:<span>Вставь жетон</span>}
        </div>
      </div>
      <button type="button" className="pub alt" disabled={busy} onClick={onChooseBadge}>{badge?'Сменить жетон':'Выбрать жетон'}</button>
    </section>
    {import.meta.env.DEV&&location.pathname==='/studio-live-preview.html'&&
      <section className="card profile-title-samples">
        <h3>Все расцветки титулов</h3>
        {BADGE_STUDIES.map(sample=><div className="title-sample" key={sample.id}>
          <small>{sample.series}</small>
          <div className="title-on-light"><PlayerTitle badge={sample}/></div>
          <div className="title-on-dark"><PlayerTitle badge={sample}/></div>
        </div>)}
      </section>}
    {draft&&<div className="card profile-media-crop">
      <h3>Кадр · {titles[draft.kind]}</h3>
      <p className="small muted" id="profile-crop-hint">Перетащи фото внутри рамки или используй стрелки на клавиатуре.</p>
      <div className={'profile-crop-frame crop-'+draft.kind}>
        <canvas ref={canvas} width={sizes[draft.kind][0]} height={sizes[draft.kind][1]} tabIndex={0} aria-label="Кадр изображения"
          aria-describedby="profile-crop-hint" onPointerDown={startDrag} onPointerMove={moveCrop}
          onLostPointerCapture={()=>{drag.current=null;}} onKeyDown={nudge}/>
      </div>
      <div className="profile-crop-tools" role="group" aria-label="Масштаб кадра">
        <button type="button" className="back" aria-label="Уменьшить" disabled={busy||zoom<=1} onClick={()=>setZoom(value=>Math.max(1,value-.25))}>−</button>
        <output>{Math.round(zoom*100)}%</output>
        <button type="button" className="back" aria-label="Увеличить" disabled={busy||zoom>=3} onClick={()=>setZoom(value=>Math.min(3,value+.25))}>+</button>
        <button type="button" className="back profile-crop-reset" disabled={busy} onClick={()=>{setZoom(1);setPosition({x:50,y:50});}}>Сбросить кадр</button>
      </div>
      <button className="pub" disabled={busy||!media?.enabled} onClick={()=>void submit(draft.kind,true)}>{busy?'Сохраняем…':'Сохранить кадр'}</button>
    </div>}
    {media&&!media.enabled&&<p className="small muted">Сохранение станет доступно после подключения хранилища.</p>}
    {(error||media?.error)&&<p role="alert">{error||media.error}</p>}
  </section>;
}
