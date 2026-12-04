import {WINTER_API,WINTER_SERVER_PREVIEW,WINTER_TEST_USER} from '../winterEvent';
import {winterRequest,winterSnapshot,winterUploadPhoto,winterPhotoBlob} from '../winterClient';
import WinterBonus from '../components/WinterBonus';
import WinterTree3D from '../components/WinterTree3D';
import {useEffect,useRef,useState} from 'react';
import YaabikRobot from '../components/YaabikRobot';
import './Yaabik.css';
import './WinterTree.css';

const cutoff=Date.parse('2026-12-31T18:59:00Z');
const midnight=Date.parse('2026-12-31T19:00:00Z');
const key='yab_winter_preview_2026';
const maxCards=5;
const demoRecipients=[
  {id:'player-two',name:'Снежный тестировщик',username:'snow_tester'},
  {id:'player-three',name:'Зимний гость',username:'winter_guest'},
  {id:'player-four',name:'Бек',username:'bek'},
  {id:'player-five',name:'Диана',username:'diana'},
  {id:'player-six',name:'Тимур',username:'timur'},
];
function read() {
  try { return JSON.parse(localStorage.getItem(key))||{}; } catch { return {}; }
}

export default function WinterTree({userId}) {
  const signRef=useRef(null),hangersRef=useRef(null);
  const dialogueRef=useRef(null);
  const [guideHeight,setGuideHeight]=useState(170);
  useEffect(()=>{
    const node=dialogueRef.current;
    if(!node)return;
    const observer=new ResizeObserver(()=>setGuideHeight(Math.ceil(node.getBoundingClientRect().height)));
    observer.observe(node);
    return()=>observer.disconnect();
  },[]);
  const personalKey=WINTER_SERVER_PREVIEW?WINTER_TEST_USER:String(userId||'guest');
  const [recipients,setRecipients]=useState(demoRecipients);
  const [serverLoading,setServerLoading]=useState(WINTER_API);
  const [serverError,setServerError]=useState('');
  const queue=useRef(Promise.resolve());
  const pending=useRef(0);
  const lastSnapshot=useRef(0);
  const liveState=useRef(null);
  const giftCount=WINTER_API?0:Math.min(100,Math.max(0,Number(new URLSearchParams(location.search).get('gifts'))||0));
  const demoGifts=giftCount>0;
  const [sampleGifts]=useState(()=>Array.from({length:giftCount},(_,index)=>({
    id:'preview-'+crypto.randomUUID(),authorId:'winter-test-'+index,
    author:['Айша','Данияр','Мира','Арсен','Соня','Тимур','Луна','Бек','Ника','Рома','Али','Диана','Алина','Илья','Аня','Макс','Саша','Катя','Лев','Яна'][index%20]+(index>=20?' '+(Math.floor(index/20)+1):''),
  })));
  const [state,setState]=useState(()=>{
    if(WINTER_API)return {};
    const previous=read();
    const reset=import.meta.env.DEV&&location.pathname==='/studio-live-preview.html'&&new URLSearchParams(location.search).get('resetRoom');
    if(!reset||previous.people?.[personalKey]?.previewReset===reset)return previous;
    const next={...previous,people:{...previous.people,[personalKey]:{...previous.people?.[personalKey],taps:0,treeTaps:0,explained:false,giftOffered:false,previewReset:reset}}};
    localStorage.setItem(key,JSON.stringify(next));
    return next;
  });
  const [now,setNow]=useState(Date.now());
  function acceptServer(data,animate=false) {
    if(data.server_time_ms<lastSnapshot.current)return;
    lastSnapshot.current=data.server_time_ms;
    const metadata=read().people?.[personalKey]||{};
    if(animate&&data.taps>=100&&(liveState.current?.taps||0)<100)setAwakening(true);
    if(animate&&data.tree_taps>=10&&!metadata.giftOffered){
      metadata.giftOffered=true;
      const local=read();localStorage.setItem(key,JSON.stringify({...local,people:{...local.people,[personalKey]:metadata}}));
      setThanks(true);
    }
    liveState.current=data;
    setState(winterSnapshot(data,personalKey,metadata));setNow(Date.now());setServerLoading(false);
  }
  useEffect(()=>{
    if(!WINTER_API)return;
    let active=true;
    const sync=async()=>{
      if(pending.current)return;
      try{const data=await winterRequest();if(active){acceptServer(data);setServerError('');}}
      catch{if(active)setServerError('Не удалось связаться с ёлкой. Повторяем подключение; прогресс сохраняется на сервере.');}
    };
    sync();
    winterRequest('/recipients').then(data=>{if(active)setRecipients(data);}).catch(()=>{});
    const timer=setInterval(sync,3000);
    return()=>{active=false;clearInterval(timer);};
  },[personalKey]);
  function sendTap() {
    if(serverLoading||serverError)return;
    const body={request_id:crypto.randomUUID(),kind:room?'tree':'room'};
    pending.current++;
    queue.current=queue.current.then(async()=>{
      try{
        let data;
        try{data=await winterRequest('/tap',body);}catch{data=await winterRequest('/tap',body);}
        acceptServer(data,true);setServerError('');
      }catch{setServerError('Не удалось подтвердить нажатие. Проверь связь; показан подтверждённый прогресс.');}
      finally{pending.current--;}
    });
  }
  const [flash,setFlash]=useState(0);
  const [gift,setGift]=useState(null);
  const [editing,setEditing]=useState(false);
  const [editingId,setEditingId]=useState(null);
  const ownCards=(state.gifts||[]).filter(item=>item.authorId===personalKey);
  const remaining=Math.max(0,maxCards-ownCards.length);
  function editCard(card=null) {
    if(saving)return;
    setEditingId(card?.id||null);setText(card?.text||'');setRecipient(card?.recipient||'');
    setRecipientQuery(recipients.find(person=>person.id===card?.recipient)?.name||'');
    setPhoto(null);setPhotoFile(null);setPhotoId(card?.photo_id||null);setSearchOpen(false);setError('');setEditing(true);
  }
  const [text,setText]=useState('');
  const [recipient,setRecipient]=useState('');
  const [recipientQuery,setRecipientQuery]=useState('');
  const [searchOpen,setSearchOpen]=useState(false);
  useEffect(()=>{
    if(!WINTER_API||!editing||!searchOpen)return;
    let active=true;
    const timer=setTimeout(()=>{
      winterRequest('/recipients?q='+encodeURIComponent(recipientQuery.trim())).then(found=>{
        if(active)setRecipients(current=>[...current.filter(person=>!found.some(item=>item.id===person.id)),...found]);
      }).catch(()=>{if(active)setError('Не удалось обновить список получателей. Попробуй снова.');});
    },200);
    return()=>{active=false;clearTimeout(timer);};
  },[editing,searchOpen,recipientQuery]);
  const query=recipientQuery.trim().replace(/^@/,'').toLocaleLowerCase('ru');
  const matchingRecipients=recipients.filter(person=>(person.name+' '+person.username).toLocaleLowerCase('ru').includes(query));
  const [photo,setPhoto]=useState(null);
  const [photoFile,setPhotoFile]=useState(null);
  const [photoId,setPhotoId]=useState(null);
  const [saving,setSaving]=useState(false);
  const [photoLoading,setPhotoLoading]=useState(false);
  useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo);},[photo]);
  useEffect(()=>{
    if(!WINTER_API||!editing||!photoId||photoFile)return;
    const controller=new AbortController();
    let active=true;
    setPhotoLoading(true);
    winterPhotoBlob(photoId,controller.signal).then(blob=>{
      if(active)setPhoto(URL.createObjectURL(blob));
    }).catch(()=>{if(active)setError('Не удалось загрузить сохранённое фото. Оно останется в открытке.');})
      .finally(()=>{if(active)setPhotoLoading(false);});
    return()=>{active=false;controller.abort();setPhotoLoading(false);};
  },[editing,photoId,photoFile]);
  const [error,setError]=useState('');
  const [bonus,setBonus]=useState(false);
  const [thanks,setThanks]=useState(false);
  const [awakening,setAwakening]=useState(false);
  useEffect(()=>{
    if(!awakening)return;
    const timer=setTimeout(()=>setAwakening(false),1900);
    return()=>clearTimeout(timer);
  },[awakening]);
  const [snowSince,setSnowSince]=useState(Date.now());
  const [snowTaps,setSnowTaps]=useState(0);
  const [signTap,setSignTap]=useState(0);
  useEffect(()=>{
    if(!signTap||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    for(const node of [signRef.current,hangersRef.current]){
      if(!node)continue;
      node.style.animation='none';
      void node.offsetWidth;
      node.style.animation='';
    }
  },[signTap]);
  const snowAmount=Math.min(1,(now-snowSince)/180000);
  function clearSign() {
    setSignTap(value=>value+1);
    if(snowAmount<.05)return;
    if(snowTaps>=2){
      setSnowSince(Date.now());
      setSnowTaps(0);
    }else setSnowTaps(value=>value+1);
  }
  const personal=state.people?.[personalKey]||{taps:0};
  const room=demoGifts||personal.taps>=100;

  const energy=Math.max(0,(state.energy||0)-Math.floor((now-(state.at||now))/1000));
  const unlocked=Boolean(state.unlocked);
  const contributions=Object.entries(state.contributions||{}).map(([id,value])=>({id,energy:Number(value.energy)||0,name:id===personalKey?'Ты':value.name||'Игрок'})).filter(item=>item.energy>0).sort((a,b)=>b.energy-a.energy||a.id.localeCompare(b.id));
  const ranking=WINTER_API?(state.leaderboard||[]).map(item=>({id:item.user_id,name:item.user_id===personalKey?'Ты':item.name,energy:item.energy,rank:item.rank})):contributions;
  const myEnergy=WINTER_API?(state.myContribution?.energy||0):contributions.find(item=>item.id===personalKey)?.energy||0;
  const myRank=WINTER_API?state.myContribution?.rank:(myEnergy?1+contributions.filter(item=>item.energy>myEnergy).length:null);
  const [leaving,setLeaving]=useState(false);
  useEffect(()=>{
    if(!room||personal.explained)return;
    const leave=setTimeout(()=>setLeaving(true),60000);
    const finish=setTimeout(()=>{
      const previous=read();
      const next={...previous,people:{...previous.people,[personalKey]:{...previous.people?.[personalKey],explained:true}}};
      localStorage.setItem(key,JSON.stringify(next));
      if(WINTER_API)setState(current=>({...current,people:{...current.people,[personalKey]:{...current.people?.[personalKey],explained:true}}}));
      else setState(next);
      setLeaving(false);
    },60700);
    return()=>{clearTimeout(leave);clearTimeout(finish);};
  },[room,personal.explained,personalKey]);
  useEffect(()=>{const timer=setInterval(()=>{if(!WINTER_API)setState(read());setNow(Date.now());},1000);return()=>clearInterval(timer);},[]);
  useEffect(()=>{const sync=()=>{if(!WINTER_API)setState(read());};window.addEventListener('storage',sync);return()=>window.removeEventListener('storage',sync);},[]);
  const update=change=>{
    const next=change(read());
    localStorage.setItem(key,JSON.stringify(next));
    setState(next);setNow(Date.now());
  };
  function tap() {
    if(!room)setFlash(value=>value+1);
    if(WINTER_API){sendTap();return;}
    let offerGift=false;
    let revealRoom=false;
    update(previous=>{
      const person=previous.people?.[personalKey]||{taps:0};
      if(person.taps<100){
        revealRoom=person.taps===99;
        return {...previous,people:{...previous.people,[personalKey]:{...person,taps:person.taps+1}}};
      }
      const next=Math.max(0,(previous.energy||0)-Math.floor((Date.now()-(previous.at||Date.now()))/1000))+1;
      const treeTaps=(person.treeTaps||0)+1;
      offerGift=treeTaps>=10&&!person.giftOffered;
      return {...previous,contributions:{...previous.contributions,[personalKey]:{name:'Игрок',energy:(previous.contributions?.[personalKey]?.energy||0)+1}},energy:next,at:Date.now(),unlocked:previous.unlocked||next>=1,people:{...previous.people,[personalKey]:{...person,treeTaps,giftOffered:person.giftOffered||offerGift}}};
    });
    if(revealRoom)setAwakening(true);
    if(offerGift)setThanks(true);
  }
  async function save(event) {
    event.preventDefault();
    if(saving)return;
    if(Date.now()>=cutoff){setError('Приём открыток закрыт');return;}
    if(!recipients.some(person=>person.id===recipient)){setError('Выбери получателя из подсказок');return;}
    const message=text.trim();
    if(!message){setError('Напиши пожелание');return;}
    if(WINTER_API){
      setSaving(true);setError('');
      try{
        let attachment=photoId;
        if(photoFile){attachment=await winterUploadPhoto(photoFile);setPhotoId(attachment);setPhotoFile(null);}
        const data=await winterRequest('/cards',{recipient_id:Number(recipient),text:message,card_id:editingId,photo_id:attachment});
        acceptServer(data);setEditing(false);
      }catch(error){setError(error.message||'Не удалось сохранить открытку');}
      finally{setSaving(false);}
      return;
    }
    const previous=read();
    const presents=previous.gifts||[];
    const mine=presents.filter(item=>item.authorId===personalKey);
    const existing=mine.find(item=>item.id===editingId);
    if(!existing&&mine.length>=maxCards){setError('Все 5 открыток уже оставлены. Можно изменить сохранённые.');return;}
    if(mine.some(item=>item.recipient===recipient&&item.id!==existing?.id)){setError('Для этого получателя уже есть открытка. Выбери её для редактирования.');return;}
    const entry={id:existing?.id||crypto.randomUUID(),authorId:personalKey,author:'Ты',recipient,text:message};
    update(latest=>({...latest,gifts:[...(latest.gifts||[]).filter(item=>item.id!==entry.id),entry]}));
    setEditing(false);
  }
  const left=Math.max(0,midnight-now);
  const hours=Math.floor(left/3600000),minutes=Math.floor(left/60000)%60,seconds=Math.floor(left/1000)%60;
  return <section className="winter-event" style={{'--winter-guide-height':guideHeight+'px'}}>
    {(WINTER_SERVER_PREVIEW||serverError)&&<div className="winter-server-status" role="status">{serverError|| (serverLoading?'Подключаем зимний сервер…':`Тестовая база · аккаунт ${WINTER_TEST_USER==='910001'?'1':'2'}`)}</div>}
    <div className={'winter-room '+(room?'room-on':'')+(room&&(demoGifts||energy>0)?' has-energy':'')+(awakening?' room-awakening':'')+(unlocked?' tree-explained':'')+(personal.explained?' guide-finished':'')+(leaving?' guide-leaving':'')} style={{'--winter-sections':Math.floor(personal.taps/25),'--winter-progress':demoGifts?1:personal.taps/100,'--winter-awake':demoGifts?1:Math.floor(personal.taps/25)/4}}>
      {[0,1].map(index=><div className={'winter-light-rail rail-'+index} key={index}><i style={{height:(demoGifts?100:Math.floor(personal.taps/25)*25)+'%'}}/></div>)}
      <div ref={hangersRef} className={'winter-sign-hangers'+(signTap?' chains-tapped':'')} aria-hidden="true">{[0,1].map(chain=><i key={chain}>{[0,1,2].map(branch=><svg key={branch} className="winter-chain-pine" style={{top:(5+branch*16)+'px'}} viewBox="0 0 30 20" shapeRendering="crispEdges" aria-hidden="true"><path d="M3 17h4v-4h5V9h6V5h6V2h3v4h-4v4h-6v4h-6v4H3z" fill="#8e7950"/><path d="M4 13V7h3v5h4V4h3v5h4V1h3v4h6v3h-7v3h-6v4H8v3H1v-3z" fill="#2f6845"/><path d="M8 14h5v3h-5zm8-5h5v3h-5zm7-6h6v3h-6zM4 9h2v4H4zm8-7h2v5h-2z" fill="#6d9b61"/></svg>)}</i>)}</div>
      <button type="button" ref={signRef} className={'winter-countdown winter-wood-sign'+(signTap?' sign-tapped':'')} onClick={clearSign}
        aria-label={'До Нового года '+hours+' часов '+minutes+' минут '+seconds+' секунд. Смахнуть снег: '+snowTaps+' из 3'}
        style={{'--sign-snow':snowAmount,'--snow-crack':snowTaps}}>
        <i className="winter-sign-edge edge-right" aria-hidden="true"/>
        <i className="winter-sign-edge edge-bottom" aria-hidden="true"/>
        <i className="winter-sign-edge edge-top" aria-hidden="true"/>
        <div className="winter-sign-copy"><span>До Нового года</span>
        <b>{[hours,minutes,seconds].map(value=>String(value).padStart(2,'0')).join(':')}</b>
        {room&&<small>Общая энергия ёлки · {energy}</small>}</div>
        <i className="winter-sign-cap" aria-hidden="true"/>
        <i className="winter-sign-snow" aria-hidden="true">{Array.from({length:30},(_,index)=><i key={index} style={{left:((index*37)%94)+'%',top:((index*29)%90)+'%',width:(9+index%4*3)+'%',height:(10+index%3*4)+'%',opacity:Math.max(0,Math.min(1,(snowAmount-index*.023)*5))}}/>)}</i>
        
      </button>
      <div className="winter-tree-reveal" inert={!room}><WinterTree3D awakening={awakening} lit={room&&(demoGifts||energy>0)} gifts={demoGifts?sampleGifts:state.gifts||[]} onGift={setGift} onEnergy={tap}/></div>
      {room&&<div className="winter-companion"><YaabikRobot theme="dark" emotion="happy"/><span className="winter-santa-hat" aria-hidden="true"><i className="santa-cap-side"/><i className="santa-cap-front"/><i className="santa-cuff-side"/><i className="santa-cuff-front"/><i className="santa-pompom"/></span></div>}
      {flash>0&&<div key={flash} className="winter-flash"/>}
      <button disabled={serverLoading} className={'winter-energy-button'+(room?' winter-energy-accessible':'')} onClick={tap} aria-label={room?'Дать энергию ёлке':'Включить свет в комнате'}><span/></button>

    </div>
    <p ref={dialogueRef} className="winter-dialogue">{room?<><small className="winter-guide-label">ЯАБИК / ДАВАЙ ЗАЖЖЁМ ЁЛКУ</small><strong>Ёлке тоже нужна энергия!</strong><span>Помоги ей зажечься: каждый клик — 1 секунда горения.</span><span>Энергия общая: все игроки заряжают одну ёлку.</span><em>Сделай 10 кликов по кнопке гирлянды — и получишь от меня подарок.</em></>:<><small className="winter-wake-eyebrow">YAB / WINTER SYSTEM</small><strong className="winter-wake-title">Разбуди страницу</strong><span className="winter-wake-caption">Твоя энергия включит свет</span></>}</p>
    {!room?<div className="winter-meter"><label>Свет в комнате · {personal.taps}/100</label><progress value={personal.taps} max="100"/></div>:<div className="winter-meter"><label>Общая энергия · {energy}</label><small>Ёлка расходует 1 энергию в секунду</small></div>}
    {room&&<button className="pub" disabled={serverLoading||!unlocked||now>=cutoff||(WINTER_API&&!state.cardsEnabled)} onClick={()=>editCard(remaining?null:ownCards[0])}>{WINTER_API&&!state.cardsEnabled?'Открытки — скоро':!unlocked?'Зажгите ёлку, чтобы оставить подарок':`Осталось открыток: ${remaining} · ${remaining?'Написать':'Посмотреть'}`}</button>}
    {room&&<section className="winter-energy-ranking" aria-labelledby="winter-ranking-title">
      <small>ВМЕСТЕ ЗАЖИГАЕМ YAB</small><h3 id="winter-ranking-title">Кто дарит больше света</h3>
      <p>Весь вклад за ивент · 1 клик = 1 энергия</p>
      {ranking.length?<ol>{ranking.slice(0,10).map(item=><li key={item.id} className={item.id===personalKey?'is-you':''}><span className="winter-rank-place">{item.rank||1+contributions.filter(other=>other.energy>item.energy).length}</span><strong>{item.name}</strong><b>{item.energy.toLocaleString('ru-RU')}<small> энергии</small></b></li>)}</ol>:<div className="winter-ranking-empty">Ёлка ждёт первых героев. Нажми кнопку гирлянды!</div>}
      <div className="winter-ranking-mine"><span>Твой вклад{myRank?` · место ${myRank}`:''}</span><strong>{myEnergy.toLocaleString('ru-RU')} энергии</strong></div>
      <p className="winter-ranking-note">Энергия ёлки расходуется, а твой вклад остаётся. Личные 100 нажатий сюда не входят.</p>
    </section>}
    {gift&&<div className="winter-overlay" role="dialog" aria-modal="true" aria-label="Подарок" onClick={()=>setGift(null)}><div className="winter-gift-card" onClick={event=>event.stopPropagation()}>
      <button type="button" className="winter-gift-close" aria-label="Закрыть подарок" onClick={()=>setGift(null)}>×</button>
      <div className="winter-gift-emblem" aria-hidden="true"><i/><b/></div>
      <small>ПОД ЁЛКОЙ YAB STUDIO</small>
      <h3>Подарок от <strong>{gift.author}</strong></h3>
      <p>Пожелание дождётся своего получателя в Новый год.</p>
      <button className="pub" onClick={()=>setGift(null)}>Вернуться к ёлке</button>
    </div></div>}
    {editing&&<div className="winter-overlay" role="dialog" aria-modal="true" aria-label="Открытка"><form onSubmit={save} className="winter-postcard-form"><div className="winter-postcard-heading"><div><small>YAB / ЗИМНЯЯ ПОЧТА</small><h3>Твоя открытка</h3></div><button type="button" disabled={saving} className="winter-postcard-close" aria-label="Закрыть редактор" onClick={()=>setEditing(false)}>×</button></div><p className="winter-postcard-quota">Осталось открыток: {remaining} из {maxCards} · разным получателям</p><div className="winter-own-postcards">{ownCards.map(card=><button type="button" key={card.id} aria-pressed={editingId===card.id} onClick={()=>editCard(card)}>{recipients.find(person=>person.id===card.recipient)?.name||"Получатель"} · изменить</button>)}{remaining>0&&editingId&&<button type="button" onClick={()=>editCard()}>Новая открытка</button>}</div><div className="winter-recipient-search"><label>Кому<input type="search" disabled={saving} placeholder="Имя или @ник" value={recipientQuery} onFocus={()=>setSearchOpen(true)} onChange={event=>{setRecipientQuery(event.target.value);setRecipient('');setSearchOpen(true);}} autoComplete="off"/></label>
 {searchOpen&&<div className="winter-recipient-results" role="group" aria-label="Подходящие получатели">
 {matchingRecipients.map(person=><button type="button" key={person.id} onClick={()=>{setRecipient(person.id);setRecipientQuery(person.name);setSearchOpen(false);}}><b>{person.name}</b><small>@{person.username}</small></button>)}
 {!matchingRecipients.length&&<p>Никого не нашли. Попробуй другое имя.</p>}
 </div>}</div><label className="winter-wish-field">Пожелание<textarea disabled={saving} placeholder="Что хочется пожелать в новом году?" maxLength="1000" value={text} onChange={event=>setText(event.target.value)} required/><small>{text.length} / 1000</small></label><label className="winter-photo-picker"><span>{photo||photoId?'Заменить фото':'Добавить фото'}</span><small>До 5 МБ · только получателю</small><input disabled={saving} type="file" accept="image/jpeg,image/png,image/webp" onChange={event=>{const file=event.target.files?.[0];if(!file)return;if(file.size>5*1024*1024){setError('Выбери фото размером до 5 МБ');return;}if(!['image/jpeg','image/png','image/webp'].includes(file.type)){setError('Поддерживаются JPEG, PNG и WebP');return;}setError('');setPhotoId(null);setPhotoFile(file);setPhoto(URL.createObjectURL(file));}}/></label>{photoLoading&&<p role="status">Загружаем сохранённое фото…</p>}{(photo||photoId)&&<div className="winter-photo-preview">{photo?<img src={photo} alt="Предпросмотр фото"/>:<span>Сохранённое фото</span>}<div><span>Фото прикреплено</span><button type="button" disabled={saving} onClick={()=>{setPhoto(null);setPhotoFile(null);setPhotoId(null);}}>Убрать фото</button></div></div>}{error&&<p role="alert">{error}</p>}<button disabled={saving||photoLoading} className="pub">{saving?"Сохраняем открытку…":editingId?"Сохранить изменения":"Положить под ёлку"}</button><button type="button" disabled={saving} className="back winter-postcard-cancel" onClick={()=>setEditing(false)}>Вернуться без сохранения</button></form></div>}
    {thanks&&<div className="winter-overlay" role="dialog" aria-modal="true" aria-label="Подарок от Яабика"><div className="winter-thanks-card">
      <div className="winter-thanks-robot"><YaabikRobot theme="dark" emotion="happy"/><span className="winter-santa-hat" aria-hidden="true"><i className="santa-cap-side"/><i className="santa-cap-front"/><i className="santa-cuff-side"/><i className="santa-cuff-front"/><i className="santa-pompom"/></span></div>
      <small>ЯАБИК / СПАСИБО ЗА ПОМОЩЬ</small>
      <h3>Спасибо, что помог зажечь ёлку!</h3>
      <p>Вот тебе подарок. Давай посмотрим, что внутри?</p>
      <button className="pub" onClick={()=>{setThanks(false);setBonus(true);}}>Забрать подарок</button>
    </div></div>}
    {bonus&&<WinterBonus userId={WINTER_SERVER_PREVIEW?WINTER_TEST_USER:userId} onClose={()=>setBonus(false)}/>}
    <p className="winter-preview-note">Локальная сцена для оценки. Общая ёлка синхронизируется между вкладками этого браузера. Отправка открыток и розыгрыш ещё не подключены.</p>
  </section>;
}

