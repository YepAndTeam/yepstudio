import {useEffect,useRef,useState} from 'react';
import {api} from '../api';
import {useStore} from '../store';
import {YAABIK_ACCESSORIES,ACCESSORY_BY_ID,ACCESSORY_SLOTS} from '../yaabikAccessories';
import YaabikRobot from '../components/YaabikRobot';
import YaabikHands from '../components/YaabikHands';
import YaabikAccessoryArt from '../components/YaabikAccessoryArt';
import StudioLoading from '../components/StudioLoading';
import './Yaabik.css';
import './YaabikWardrobe.css';

export default function YaabikWardrobe({onBack,onSaved,initialItem}) {
  const {theme,me}=useStore();
  const [data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[reload,setReload]=useState(0);
  const [selected,setSelected]=useState(initialItem||null),[showSelected,setShowSelected]=useState(Boolean(initialItem)),[hands,setHands]=useState(false),[note,setNote]=useState('Примерь деталь. Я пока постою спокойно.');
  const working=useRef(false),alive=useRef(true);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
  useEffect(()=>{
    let active=true;
    api('/yaabik/wardrobe').then(value=>{if(active){setData(value);setSelected(current=>current||value.equipped.antenna||'signal');setError('');}}).catch(e=>{if(active)setError(e.message);});
    return()=>{active=false;};
  },[me?.id,reload]);
  const item=ACCESSORY_BY_ID[selected]||YAABIK_ACCESSORIES[0],slot=item.slot;
  const owned=data?.unlocked.includes(item.id),worn=data?.equipped[slot]===item.id;
  const preview=showSelected?{...data?.equipped,[slot]:item.id}:{...data?.equipped};
  const choose=id=>{setSelected(id);setShowSelected(true);};
  const act=async(kind,body)=>{
    if(working.current)return;
    working.current=true;setBusy(true);setError('');
    try{
      const next=await api('/yaabik/wardrobe/'+kind,'POST',body);
      if(!alive.current)return;
      setData(next);onSaved?.(next);setShowSelected(body.accessory_id!==null);
      setNote(kind==='unlock'?'Деталь теперь твоя. Наденем?':body.accessory_id===null?'Аккуратно убрал. Деталь остаётся у тебя.':item.reaction);
    }catch(e){if(alive.current)setError(e.message);}
    finally{working.current=false;if(alive.current)setBusy(false);}
  };
  return <section className="yaabik-wardrobe">
    <button className="back" onClick={onBack}>‹ Назад</button>
    <header className="wardrobe-heading"><small>YAB / CUSTOM SHOP</small><h2>Примерочная Яабика</h2><p>Маленькие детали твоего напарника.</p></header>
    {!data?<>{error?<div className="card" role="alert">{error}<button className="back" onClick={()=>setReload(n=>n+1)}>Повторить</button></div>:<StudioLoading compact label="Раскладываем детали…"/>}</>:<>
      <div className="wardrobe-stage"><div className="wardrobe-stage-top"><span>ЯАБИК / 01</span><b>{worn||!showSelected?'ТВОЙ ОБЛИК':'ПРИМЕРКА'}</b></div>
        <div className="wardrobe-pet" key={item.id}><YaabikRobot theme={theme} skin={data.skin} emotion="happy" accessories={preview}/></div>
        <div className="wardrobe-plinth"/><button className="wardrobe-inspect" onClick={()=>setHands(true)}>Рассмотреть со всех сторон</button>
      </div>
      <p className="wardrobe-voice" role="status"><small>ЯАБИК</small>{note}</p>
      <div className="wardrobe-kit-bar"><div><small>ИЗ ПОСЫЛОК БЕКОВИЧА</small><b>Наборы деталей</b></div><strong>{data.kits}<span> шт.</span></strong></div>
      <div className="wardrobe-slots" role="group" aria-label="Место для детали">{ACCESSORY_SLOTS.map(s=><button key={s.id} aria-pressed={slot===s.id} disabled={busy} onClick={()=>{choose(data.equipped[s.id]||YAABIK_ACCESSORIES.find(a=>a.slot===s.id).id);setNote('Примерь деталь. Я пока постою спокойно.');}}><small>{s.number}</small>{s.name}<i className={data.equipped[s.id]?'filled':''}/></button>)}</div>
      <div className="wardrobe-options">{YAABIK_ACCESSORIES.filter(a=>a.slot===slot).map(a=><button key={a.id} className="wardrobe-option" aria-label={'Примерить: '+a.name} aria-pressed={item.id===a.id&&showSelected} disabled={busy} style={{'--part-color':a.color}} onClick={()=>{choose(a.id);setNote(a.reaction);}}><span className="wardrobe-part-art"><YaabikAccessoryArt id={a.id}/></span><b>{a.name}</b><small>{data.equipped[slot]===a.id?'Надето':data.unlocked.includes(a.id)?'В коллекции':'За 1 набор'}</small></button>)}</div>
      <div className="wardrobe-detail"><div><small>{owned?(item.starter?'СТАРТОВАЯ ДЕТАЛЬ':'В ТВОЕЙ КОЛЛЕКЦИИ'):'ДЕТАЛЬ ИЗ НАБОРА'}</small><h3>{item.name}</h3></div><p>{item.description}</p>
        {error&&<p className="wardrobe-error" role="alert">{error}</p>}
        <button className="pub wardrobe-primary" disabled={busy||worn||(!owned&&!data.kits)} onClick={()=>act(owned?'equip':'unlock',owned?{slot,accessory_id:item.id}:{accessory_id:item.id})}>{busy?'Сохраняем…':worn?'Уже надето':owned?'Надеть на Яабика':data.kits?'Получить деталь · 1 набор':'Нужен набор Бековича'}</button>
        {data.equipped[slot]&&<button className="back wardrobe-remove" disabled={busy} onClick={()=>act('equip',{slot,accessory_id:null})}>Снять: {ACCESSORY_BY_ID[data.equipped[slot]].name}</button>}
        {!owned&&<p className="wardrobe-help">Один набор открывает выбранную деталь навсегда. Примерка бесплатная.</p>}
      </div>
      <p className="wardrobe-footnote">Детали меняют внешний вид Яабика в комнате и в руках. На очки, Йеры и скорость игр они не влияют.</p>
      {hands&&<YaabikHands theme={theme} skin={data.skin} emotion="happy" accessories={preview} onPet={()=>false} preview onClose={()=>setHands(false)}/>}
    </>}
  </section>;
}
