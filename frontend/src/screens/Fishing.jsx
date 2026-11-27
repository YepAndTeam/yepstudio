import {useEffect,useRef,useState} from 'react';
import FishingCatch, {FishingSprite} from './FishingCatch';
import {api} from '../api';
import './Fishing.css';

const fish = [
  {name:'Карась',rarity:'Обычная',weight:58,taps:4,beat:690,tolerance:210,turns:2,zone:24,pass:2300,reward:2},
  {name:'Окунь',rarity:'Редкая',weight:18,taps:5,beat:590,tolerance:160,turns:3,zone:18,pass:1950,reward:4},
  {name:'Импульсный окунь',rarity:'Редкая',weight:10,taps:5,beat:580,tolerance:160,turns:3,zone:18,pass:1950,reward:4},
  {name:'Лунная щука',rarity:'Эпическая',weight:7,taps:7,beat:500,tolerance:130,turns:4,zone:13,pass:1850,reward:7},
  {name:'Сигнальный угорь',rarity:'Эпическая',weight:4,taps:7,beat:490,tolerance:130,turns:4,zone:13,pass:1850,reward:7},
  {name:'Зеркальный карп',rarity:'Легендарная',weight:2,taps:9,beat:450,tolerance:115,turns:5,zone:11,pass:1900,reward:12},
  {name:'Осётр RX-01',rarity:'Легендарная',weight:1,taps:9,beat:440,tolerance:115,turns:5,zone:11,pass:1900,reward:12},
];
const upgrades=[
  {cost:8, requirements:[{names:['Карась'],count:2},{names:['Окунь'],count:1}]},
  {cost:18, requirements:[{names:['Импульсный окунь'],count:2},{names:['Лунная щука'],count:1}]},
  {cost:35, requirements:[{names:['Сигнальный угорь'],count:1},{names:['Зеркальный карп','Осётр RX-01'],count:1}]},
];
const caughtFor=(catches,requirement)=>requirement.names.reduce((total,name)=>total+(catches[name]||0),0);
const canUpgrade=(progress,upgrade)=>Boolean(upgrade&&progress.points>=upgrade.cost&&
  upgrade.requirements.every(requirement=>caughtFor(progress.catches,requirement)>=requirement.count));
const rods=[
  {name:'Бамбук',shaft:'#cead79',reel:'#c6ba9d'},
  {name:'Стеклопластик',shaft:'#72bea6',reel:'#b9eed7'},
  {name:'Карбон',shaft:'#9aadd5',reel:'#d5e3fb'},
  {name:'Титан',shaft:'#e0ae64',reel:'#ffe4a1'},
];

function catchWeight(item,moonBait) {
  if(!moonBait)return item.weight;
  const boost={Эпическая:44/11,Легендарная:10/3};
  return item.weight*(boost[item.rarity]??46/86);
}

function rollFish(moonBait) {
  let roll=Math.random()*100;
  return fish.find(item=>(roll-=catchWeight(item,moonBait))<0)||fish.at(-1);
}

const rarities=[...new Set(fish.map(item=>item.rarity))];
const chanceText=(rarity,moonBait)=>fish.filter(item=>item.rarity===rarity)
  .reduce((sum,item)=>sum+catchWeight(item,moonBait),0).toLocaleString('ru-RU',{maximumFractionDigits:1})+'%';

function readProgress(key) {
  try {
    const value=JSON.parse(localStorage.getItem(key));
    if(value&&Number.isInteger(value.level)&&value.level>=0&&value.level<=3&&Number.isSafeInteger(value.points)&&value.points>=0){
      const catches={};
      for(const {name} of fish){
        const count=value.catches?.[name];
        if(Number.isSafeInteger(count)&&count>0)catches[name]=count;
      }
      return {...value,catches};
    }
  } catch {}
  return {level:0,points:0,catches:{}};
}

export default function Fishing({onBack,userId,backLabel='К Яабику'}) {
  const isPreview=import.meta.env.DEV&&location.pathname==='/studio-live-preview.html';
  const storageKey='yab_fishing_v1:'+String(userId||'guest');
  const [progress,setProgress]=useState(()=>readProgress(storageKey));
  const [run,setRun]=useState(null);
  const [phase,setPhase]=useState('idle');
  const [count,setCount]=useState(0);
  const [misses,setMisses]=useState(0);
  const [previewRod,setPreviewRod]=useState('');
  const [previewFish,setPreviewFish]=useState('');
  const [trophyWall,setTrophyWall]=useState(false);
  const [showSampleTrophies,setShowSampleTrophies]=useState(false);
  const [bait,setBait]=useState(0),[moonBait,setMoonBait]=useState(false);
  const [starting,setStarting]=useState(false),[baitError,setBaitError]=useState('');
  const baitRequest=useRef(null),castPending=useRef(false),mounted=useRef(false);
  const locked=useRef(false);
  const start=useRef(0);
  const lastTap=useRef(-Infinity);
  const cursor=useRef(null);
  const config=run?.fish;
  const rodLevel=previewRod===''?progress.level:Number(previewRod);
  const level=['waiting','bite','rhythm','direction','hook'].includes(phase)?run.level:rodLevel;
  const zone=config?config.zone+level*2:0;
  const allowance=1+level;
  const rod=rods[level];
  const practice=previewRod!==''||previewFish!=='';
  const discovered=fish.filter(item=>progress.catches[item.name]>0);

  useEffect(()=>{
    mounted.current=true;
    api('/bekovich/fishing-bait').then(result=>{if(mounted.current)setBait(result.remaining);})
      .catch(error=>{if(mounted.current)setBaitError(error.message);});
    return()=>{mounted.current=false;};
  },[]);
  useEffect(()=>{try{localStorage.setItem(storageKey,JSON.stringify(progress));}catch{}},[progress,storageKey]);
  useEffect(()=>{
    if(phase!=='waiting'&&phase!=='bite')return;
    const timer=setTimeout(()=>{
      if(phase==='waiting')setPhase('bite');
      else {
        start.current=performance.now();
        setPhase('rhythm');
      }
    },phase==='waiting'?run.wait:950);
    return()=>clearTimeout(timer);
  },[phase,run]);
  useEffect(()=>{
    if(phase!=='rhythm'&&phase!=='hook')return;
    let frame;
    function tick(now) {
      const elapsed=Math.max(0,now-start.current);
      const ratio=phase==='hook'?elapsed/config.pass:(elapsed%config.beat)/config.beat;
      if(cursor.current)cursor.current.style.left=Math.min(1,ratio)*100+'%';
      if(phase==='hook'&&elapsed>=config.pass||phase==='rhythm'&&elapsed>=config.beat*(config.taps+5)){
        locked.current=true;
        setPhase('lost');
        return;
      }
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  },[phase,config]);

  async function cast() {
    if(castPending.current)return;
    const applyBait=moonBait&&bait>0&&!practice;
    if(applyBait){
      castPending.current=true;
      setStarting(true);
      setBaitError('');
      try{
        baitRequest.current??=crypto.randomUUID().replaceAll('-','');
        const result=await api('/bekovich/fishing-bait','POST',{request_id:baitRequest.current});
        baitRequest.current=null;
        if(!mounted.current)return;
        setBait(result.remaining);
      }catch(error){
        if(mounted.current)setBaitError(error.message);
        return;
      }finally{
        castPending.current=false;
        if(mounted.current)setStarting(false);
      }
    }
    const target=fish.find(item=>item.name===previewFish)||rollFish(applyBait);
    setRun({fish:target,level:rodLevel,practice,moon:applyBait,wait:5000+Math.floor(Math.random()*5001),turns:Array.from({length:target.turns},()=>Math.random()<.5?'left':'right'),target:36+Math.floor(Math.random()*35)});
    setCount(0);
    setMisses(0);
    lastTap.current=-Infinity;
    locked.current=false;
    setPhase('waiting');
  }

  function miss() {
    if(misses>=allowance){
      locked.current=true;
      setPhase('lost');
      return false;
    }
    setMisses(misses+1);
    return true;
  }

  function tap() {
    if(phase!=='rhythm'||locked.current)return;
    const elapsed=performance.now()-start.current;
    const targetBeat=Math.round(elapsed/config.beat);
    if(targetBeat===lastTap.current)return;
    const skipped=Number.isFinite(lastTap.current)&&targetBeat>lastTap.current+1;
    lastTap.current=targetBeat;
    if(skipped&&!miss())return;
    if(skipped&&Math.abs(elapsed-targetBeat*config.beat)>config.tolerance+level*12)return;
    if(!skipped&&Math.abs(elapsed-targetBeat*config.beat)>config.tolerance+level*12){miss();return;}
    if(count+1===config.taps){setCount(0);setPhase('direction');}
    else setCount(count+1);
  }

  function chooseDirection(direction) {
    if(phase!=='direction'||locked.current)return;
    if(run.turns[count]!==direction&&!miss())return;
    if(count+1===config.turns){
      start.current=performance.now();
      setPhase('hook');
    } else setCount(count+1);
  }

  function hook() {
    if(phase!=='hook'||locked.current)return;
    locked.current=true;
    const position=(performance.now()-start.current)/config.pass*100;
    if(Math.abs(position-run.target)>zone/2){setPhase('lost');return;}
    if(!run.practice)setProgress(value=>({...value,points:value.points+config.reward,
      catches:{...value.catches,[config.name]:(value.catches[config.name]||0)+1}}));
    setPhase('caught');
  }

  const upgrade=upgrades[progress.level];
  const playing=['waiting','bite','rhythm','direction','hook'].includes(phase);
  if(trophyWall){
    const trophies=isPreview&&showSampleTrophies?fish:discovered;
    return <section className="fishing-page fishing-trophy-page">
      <button className="back" onClick={()=>setTrophyWall(false)}>‹ К водоёму</button>
      <h2>Стена трофеев</h2>
      <p className="small muted">Открыто видов: {discovered.length} из {fish.length}</p>
      {isPreview&&<label className="fishing-trophy-toggle">
        <input type="checkbox" checked={showSampleTrophies} onChange={event=>setShowSampleTrophies(event.target.checked)}/>
        Показать все виды на стенде
      </label>}
      <div className="fishing-trophy-wall">
        {trophies.length===0&&<p className="fishing-wall-empty">Поймай первую рыбу, чтобы повесить её на стену.</p>}
        {trophies.map(item=><figure className="fishing-trophy" key={item.name} data-rarity={item.rarity}>
          <FishingSprite name={item.name}/>
          <figcaption>
            <strong>{item.name}</strong>
            <small>{item.rarity} · {progress.catches[item.name]?'Поймано: '+progress.catches[item.name]:'Образец'}</small>
          </figcaption>
        </figure>)}
      </div>
    </section>;
  }
  const bent=phase==='rhythm'&&count%2===1;
  const tipY=phase==='bite'?69:59;
  const bend=phase==='bite'?[240,78]:bent?[264,122]:[247,94];
  const rodPoints=Array.from({length:15},(_,index)=>{
    const t=index/14, u=1-t;
    return [u*u*322+2*u*t*bend[0]+t*t*218,u*u*158+2*u*t*bend[1]+t*t*tipY];
  });
  return <section className="fishing-page">
    <button className="back" onClick={onBack}>‹ {backLabel}</button>
    <h2>Техводоём Яабика</h2>
    <button type="button" className="card profile-menu-row fishing-trophy-link" disabled={playing||starting} onClick={()=>setTrophyWall(true)}>
      <span><b>Стена трофеев</b><small>Открыто видов: {discovered.length} из {fish.length}</small></span><span aria-hidden="true">›</span>
    </button>
    <div className="fishing-pond" data-phase={phase} data-moon={Boolean(playing&&run?.moon)} aria-hidden="true">
      <svg viewBox="0 0 360 160" preserveAspectRatio="none">
        <path d="M0 0h360v44H0z" fill="#b5c9c4"/>
        <path d="M0 35h22V23h17V12h21v8h24v13h30v9h33l36-12h39l15 5h39V24h20V12h24v9h17v9h23v17H0z" fill="#738d81"/>
        <path d="M0 33h18v-9h16v8h12v6h29v8H0zm279 9h22v-6h11V23h11v10h13v-7h12v11h12v12h-81z" fill="#405e55"/>
        <path d="M0 47h360v5H0z" fill="#a8aa83"/>
        <path d="M96 24h49v26H96zM104 15h30v9h-30zM259 31h35v20h-35z" fill="#384e51"/>
        <path d="M100 28h40v3h-40zm0 8h40v2h-40z" fill="#819895"/>
        <path d="M128 26v28h-18v9m168-28v23h-11v10" fill="none" stroke="#97b8ac" strokeWidth="4"/>
        <path d="M104 48h22v3h-22m151 3h43v4h-43" fill="#6fe5c4"/>
        <path d="M110 63v21m157-16v13" stroke="#70d8c1" opacity=".34" strokeWidth="3"/>
        <path d="M0 51h53l38 18v7L48 60H0z" fill="#37474a"/>
        <path d="M0 53h50l40 18" stroke="#d0ab66" strokeWidth="2" strokeDasharray="6 4" fill="none"/>
        <path d="M0 52h48v3h27v4H34v3H0zm213 0h45v4h-22v4h-34v-4h11zm79 0h68v9h-35v-4h-33z" fill="#2e5659" opacity=".55"/>
        <path d="M16 37v10m16-9v9m274-9v10m14-12v12m8-11v11" stroke="#283f38" strokeWidth="2"/>
        <path d="M0 54h68m18 7h52m63-5h58m24 9h64M10 77h25m43 13h65m110-11h58m19 21h30M0 117h43m87-8h38m61 16h33M88 141h53m5 8h68" stroke="#b9e3db" strokeOpacity=".37" fill="none"/>
        <path d="M0 141h25v-9h31v9h23v8h19v11H0z" fill="#655b48"/>
        <path d="M5 142v-17h4v17m6-3v-10h4v10m28-5v-16h4v16m4 0v-11h4v11" stroke="#789877" strokeWidth="2"/>
        <path d="M11 156h23l11 4H0zm33-12h13l7 5H42z" fill="#96846d"/>
        <path d="M56 117h8v3h-8zm9-2h8v3h-8zm199-28h9v3h-9zm9-2h7v3h-7z" fill="#779d7f"/>
        <g className="fishing-reflections" fill="#80dbba">
          <path d="M97 56h28v2H97zm7 6h18v2h-18zm-4 7h17v2h-17z"/>
          <path d="M277 59h35v2h-35zm5 6h23v2h-23zm7 7h12v2h-12z"/>
        </g>
        <g className="fishing-swell" fill="none" stroke="#9bddd0" strokeWidth="1.5">
          <path d="M-30 95q22-6 44 0t44 0t44 0t44 0t44 0t44 0t44 0t44 0t44 0t44 0" opacity=".5"/>
          <path d="M-24 125q32-8 64 0t64 0t64 0t64 0t64 0t64 0t64 0" opacity=".65"/>
        </g>
        <g className="fishing-water-rings" fill="none" stroke="#b7fff0" strokeWidth="1.4">
          <ellipse cx="110" cy="81" rx="23" ry="6"/>
          <ellipse cx="267" cy="81" rx="20" ry="5"/>
        </g>
        <g className="fishing-current" fill="none">
          <path d="M12 68h26m30 16h46m114-12h30m31 24h37" stroke="#c7ede5" strokeOpacity=".45"/>
          <path d="M29 103h33m60 24h38m41 12h48m27-24h66" stroke="#93d9ce" strokeOpacity=".38"/>
        </g>
        <g className="fishing-outflow" fill="none" stroke="#a9ead9" strokeOpacity=".58">
          <ellipse cx="110" cy="81" rx="12" ry="3"/>
          <ellipse cx="267" cy="81" rx="10" ry="3"/>
        </g>
        <g className="fishing-night">
          <path d="M0 0h360v52H0z" fill="#09122b" opacity=".84"/>
          <path d="M0 52h360v108H0z" fill="#101d42" opacity=".69"/>
          <path d="M23 12h2v2h-2zm45 10h2v2h-2zm85-11h2v2h-2zm111 7h2v2h-2zm69-11h2v2h-2z" fill="#d9daff"/>
          <path d="M105 47h20m154 6h21" stroke="#72d9d1" strokeWidth="1.5" opacity=".8"/>
          <g className="fishing-moon-reflection" fill="#f1e8ff">
            <path d="M186 67h11l-2 3h-16zm25 0h8l6 3h-16z" opacity=".42"/>
            <path d="M175 73h20l4 4h-31zm37 0h15l5 4h-24z" opacity=".63"/>
            <path d="M168 80h30l-6 5h-28zm44 0h20l5 5h-29zm29 1h6l-2 3h-5z" opacity=".77"/>
            <path d="M165 88h24l6 4h-29zm39 0h32l-2 4h-33z" opacity=".71"/>
            <path d="M172 96h26l-4 4h-17zm40 0h21l-6 4h-17zm28 0h5l-3 3h-4z" opacity=".59"/>
            <path d="M181 104h11l-3 3h-6zm28 0h15l-7 3h-10zm-20 8h24l-4 2h-17z" opacity=".37"/>
          </g>
        </g>
        {playing&&<g transform="translate(172 117)">
          <g key={phase==='direction'?'swim-'+count:'swim'} className="fishing-swimmer" data-turn={phase==='direction'?run.turns[count]:undefined}>
            {progress.catches[config.name]||run.practice
              ?<FishingSprite name={config.name} x="-22" y="-13" width="44" height="31"/>
              :<path d="M-16 2l-8-5v12l8-4q17 14 33-2Q8-9-16 2Z" fill="#88b8b8"/>}
          </g>
        </g>}
        <g className="fishing-tackle" data-pull={phase==='rhythm'&&count>0?count%2:undefined}>
          {rodPoints.slice(1).map(([x,y],index)=>{
            const [fromX,fromY]=rodPoints[index];
            const width=5-index*.28;
            const segment=`M${fromX} ${fromY}L${x} ${y}`;
            return <g key={index} fill="none" strokeLinecap="round">
              <path d={segment} stroke="#20262b" strokeWidth={width+1.45}/>
              <path d={segment} stroke={rod.shaft} strokeWidth={width}/>
            </g>;
          })}
          <polyline points={[[290,133],...rodPoints.filter((_,index)=>[6,9,12,14].includes(index)).map(([x,y])=>[x-1,y+3]),[218,tipY]].map(point=>point.join(',')).join(' ')} fill="none" stroke="#e5efe6" strokeOpacity=".82" strokeWidth=".75"/>
          {[6,9,12].map((index)=><ellipse key={index} cx={rodPoints[index][0]-1} cy={rodPoints[index][1]+3} rx="3.3" ry="1.9" transform={`rotate(-34 ${rodPoints[index][0]-1} ${rodPoints[index][1]+3})`} fill="none" stroke={rod.reel} strokeWidth="1.2"/>)}
          <path d="m323 160-30-29" stroke="#4a3429" strokeWidth="16"/>
          <path d="m323 157-27-26" stroke="#a07b59" strokeWidth="7"/>
          <path d="m318 157 6-5m-13-2 6-5m-13-2 6-5" stroke="#d1a982" strokeWidth="2"/>
          <path d="m292 135-10 6-8-8" fill="none" stroke={rod.reel} strokeWidth="3"/>
          <path d="M272 126h8v8h-8z" fill="#282d32"/>
          <circle cx="292" cy="135" r="11" fill="#232830" stroke={rod.reel} strokeWidth="2"/>
          <path d="M282 134q-9-9 1-17l7 1q5 3 8 9" fill="none" stroke={rod.reel} strokeWidth="1.8"/>
          <path d="M283 131l6-9 5 3-1 8z" fill={rod.reel}/>
          <circle cx="292" cy="135" r="6" fill="#65777d" stroke="#252a2f" strokeWidth="2"/>
          <circle cx="292" cy="135" r="2.5" fill="#e4bb6d"/>
        </g>
        <g className="fishing-cast">
          <path className="fishing-cast-line" pathLength="1" d={phase==='bite'?'M218 69Q190 93 172 108':'M218 59Q188 53 172 97'} fill="none" stroke="#eaf6e0" strokeOpacity=".72"/>
          <g transform="translate(-70 0)">
          <ellipse cx="242" cy="102" rx="18" ry="4" fill="none" stroke="#b6e4da" strokeOpacity=".58"/>
          {phase==='waiting'&&<ellipse className="fishing-cast-splash" cx="242" cy="102" rx="20" ry="5" fill="none" stroke="#e3fff5" strokeWidth="2"/>}
          {phase==='bite'&&<g className="fishing-splash" fill="none" stroke="#e3fff5" strokeWidth="2">
            <ellipse cx="242" cy="103" rx="26" ry="7" opacity=".68"/>
            <path d="m229 98-7-8m19 5-2-14m13 18 9-10m-25 10-9-4m25 9 16-3"/>
          </g>}
          <g className="fishing-bobber">
            <path d="M242 90v6" stroke="#e7f2e5" strokeWidth="2"/>
            <path d="M238 96h8v4h-8z" fill="#f5e6ba"/>
            <path d="M238 100h8l-2 5h-4z" fill="#f7816a"/>
          </g>
          </g>
        </g>
      </svg>
    </div>
    <div className="card fishing-controls">
      {phase==='waiting'&&<p role="status">Поплавок на воде. Ждём поклёвку…</p>}
      {phase==='bite'&&<h3 className="fishing-bite" role="status">Клюёт!</h3>}
      {playing&&phase!=='waiting'&&phase!=='bite'&&<p>{config.rarity} рыба · Осталось ошибок: {allowance-misses}</p>}
      {phase==='rhythm'&&<>
        <h3>Держи ритм · {count}/{config.taps}</h3>
        <p>Тапай, когда указатель рядом с краем шкалы.</p>
        <div className="fishing-meter rhythm" style={{'--beat-zone':(config.tolerance+level*12)/config.beat*100+'%'}}><i ref={cursor}/></div>
        <button className="pub" onClick={tap}>Подмотать леску</button>
      </>}
      {phase==='direction'&&<>
        <h3>Угадай рывок · {count+1}/{config.turns}</h3>
        <p>След на воде подскажет направление.</p>
        <div className={'fishing-wake wake-'+run.turns[count]} aria-hidden="true"><i/><i/><i/></div>
        <div className="fishing-directions"><button className="pub alt" onClick={()=>chooseDirection('left')}>← Влево</button><button className="pub alt" onClick={()=>chooseDirection('right')}>Вправо →</button></div>
      </>}
      {phase==='hook'&&<>
        <h3>Подсекай!</h3>
        <p>Нажми, когда указатель попадёт в зелёную зону.</p>
        <div className="fishing-meter"><b style={{left:run.target-zone/2+'%',width:zone+'%'}}/><i ref={cursor}/></div>
        <button className="pub" onClick={hook}>Подсечь</button>
      </>}
      {!playing&&<>
        {phase==='caught'&&<FishingCatch fish={config} showReward={!run.practice}/>}
        {phase==='lost'&&<p role="status">Рыба сорвалась. Можно попробовать снова.</p>}
        <label className="fishing-bait"><input type="checkbox" checked={moonBait&&bait>0&&!practice} disabled={!bait||practice||starting} onChange={event=>setMoonBait(event.target.checked)}/>
          <span>Лунная наживка · {bait} шт.<small>Эпическая · 44%  /  Легендарная · 10%</small></span>
        </label>
        {baitError&&<p role="alert">{baitError}</p>}
        <button className="pub" onClick={cast} disabled={starting}>{starting?'Готовим наживку…':'Забросить удочку'}</button>
      </>}
    </div>
    <div className="card fishing-rod">
      <h3>{rod.name} · удочка ур. {level+1}</h3>
      <p>{progress.points} опыта рыбалки. Улучшение даёт запас на ошибку и расширяет зону подсечки.</p>
      {upgrade&&<div className="fishing-upgrade-requirements">
        <b>До удочки «{rods[progress.level+1].name}»</b>
        <ul>
          <li><span>Опыт рыбалки</span><strong>{Math.min(progress.points,upgrade.cost)} / {upgrade.cost}</strong></li>
          {upgrade.requirements.map(requirement=>{
            const count=Math.min(caughtFor(progress.catches,requirement),requirement.count);
            const names=requirement.names.map(name=>{
              if(isPreview||progress.catches[name])return name;
              const species=fish.find(item=>item.name===name);
              return species.rarity+' рыба (?)';
            });
            return <li key={requirement.names[0]}><span>{[...new Set(names)].join(' или ')}</span><strong data-ready={count===requirement.count}>{count} / {requirement.count}</strong></li>;
          })}
        </ul>
      </div>}
      <button className="pub alt" disabled={playing||starting||previewRod!==''||!canUpgrade(progress,upgrade)}
        onClick={()=>setProgress(value=>value.level===progress.level&&canUpgrade(value,upgrade)?{...value,level:value.level+1,points:value.points-upgrade.cost}:value)}>
        {upgrade?'Улучшить · '+upgrade.cost+' опыта':'Максимальный уровень'}
      </button>
    </div>
    <section className="card">
      <details className="fishing-odds">
        <summary>Шансы на встречу</summary>
        <table>
          <thead><tr><th scope="col">Редкость</th><th scope="col">Обычно</th><th scope="col">С наживкой</th></tr></thead>
          <tbody>{rarities.map(rarity=><tr key={rarity}><th scope="row">{rarity}</th><td>{chanceText(rarity,false)}</td><td>{chanceText(rarity,true)}</td></tr>)}</tbody>
        </table>
      </details>
    </section>
    {isPreview&&<section className="card fishing-preview">
      <h3>Тестовый стенд рыбалки</h3>
      <label>Удочка<select value={previewRod} disabled={playing||starting} onChange={event=>setPreviewRod(event.target.value)}>
        <option value="">Моя удочка</option>
        {rods.map((item,index)=><option key={item.name} value={index}>{item.name} · ур. {index+1}</option>)}
      </select></label>
      <label>Рыба на следующий заброс<select value={previewFish} disabled={playing||starting} onChange={event=>setPreviewFish(event.target.value)}>
        <option value="">Случайная</option>
        {fish.map(item=><option key={item.name} value={item.name}>{item.name} · {item.rarity.toLowerCase()}</option>)}
      </select></label>
      <p className="small muted">С выбранной удочкой или рыбой заброс считается тренировочным.</p>
      <details><summary>Посмотреть все спрайты рыб</summary>
        {fish.map(item=><FishingCatch key={item.name} fish={item} showReward={false}/>)}
      </details>
    </section>}
  </section>;
}
