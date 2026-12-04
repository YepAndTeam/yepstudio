import {WINTER_API,WINTER_SERVER_PREVIEW} from '../winterEvent';
import {winterRequest} from '../winterClient';
import {useEffect,useRef,useState} from 'react';
import YaabikRobot from './YaabikRobot';

const prizes=[
  {id:'telegram',chance:5,title:'Подарок Telegram',copy:'Бека отправит подарок лично.'},
  {id:'beka',chance:30,title:'Личная открытка от Беки',copy:'Бека сам подготовит и отправит тебе пожелание.'},
  {id:'bot',chance:55,title:'Новогодняя открытка',copy:'Новогодняя открытка сохранена за тобой. Выдачу откроем позже.'},
  {id:'coal',chance:10,title:'Уголёк',copy:'Яабик заглянул в коробку: «Кажется, кто-то запасался теплом…»'},
];
function PrizeArt({id}) {
  return <svg viewBox="0 0 64 64" shapeRendering="crispEdges" aria-hidden="true">
    {id==='telegram'?<>
      <path d="M12 25h40v30H12z" fill="#b94751"/><path d="M8 19h48v10H8z" fill="#df6267"/>
      <path d="M27 19h10v36H27z" fill="#f1cd85"/><path d="M15 9h12v5h10V9h12v10H15z" fill="#e3bc73"/>
      <path d="M17 32h6v19h-6z" fill="#ee7771"/>
    </>:id==='coal'?<>
      <path d="M19 16h21v5h8v11h6v14h-8v8H17v-6H9V30h5V21h5z" fill="#35414c"/>
      <path d="M19 21h17v6H24v10H14v-7h5z" fill="#7b8891"/><path d="M31 29h15v8h-7v11H23v-6h8z" fill="#202932"/>
      <path d="M40 22h5v5h-5zM17 42h5v6h-5z" fill="#a2a8a7"/>
    </>:<>
      <path d="M7 18h50v35H7z" fill="#b99865"/><path d="M10 21h44v29H10z" fill="#efdbaf"/>
      <path d="m10 22 22 16 22-16M10 49l16-12m28 12L38 37" fill="none" stroke="#a77b53" strokeWidth="3"/>
      {id==='bot'&&<><path d="M25 3h14v3h4v18H21V6h4z" fill="#526c65"/><path d="M24 8h16v12H24z" fill="#152e2e"/><path d="M27 11h3v3h-3zm7 0h3v3h-3zm-5 5h6v2h-6z" fill="#b3f2c9"/><path d="M31 0h3v5h-3z" fill="#d9c697"/></>}
    </>}
  </svg>;
}

export default function WinterBonus({userId,onClose}) {
  const key='yab_winter_bonus_demo_2026:'+String(userId||'guest');
  const [result,setResult]=useState(()=>{if(WINTER_API)return null;try{return prizes.find(prize=>prize.id===localStorage.getItem(key));}catch{return null;}});
  const [phase,setPhase]=useState('subscription');
  const [busy,setBusy]=useState(WINTER_API);
  const [eligible,setEligible]=useState(!WINTER_API);
  const [subscribed,setSubscribed]=useState(false);
  const [checkMode,setCheckMode]=useState('missing');
  const [message,setMessage]=useState('');
  const [sample,setSample]=useState('');
  const [reel,setReel]=useState([]);
  const [spinning,setSpinning]=useState(false);
  const timer=useRef(null),locked=useRef(false);
  useEffect(()=>()=>clearTimeout(timer.current),[]);

  useEffect(()=>{
    if(!WINTER_API)return;
    let active=true;
    winterRequest('/bonus').then(data=>{
      if(!active)return;
      setEligible(data.eligible);
      if(data.result){setResult(prizes.find(item=>item.id===data.result));setSubscribed(true);setPhase('result');}
      else if(!data.eligible)setMessage(`До подарка осталось ${Math.max(0,10-data.tree_taps)} кликов по гирлянде.`);
    }).catch(error=>{if(active)setMessage(error.message);}).finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;};
  },[]);
  async function check() {
    if(busy)return;
    if(WINTER_API){
      setBusy(true);setMessage('');
      try{
        if(WINTER_SERVER_PREVIEW)await winterRequest('/local/subscription',{mode:checkMode});
        const data=await winterRequest('/bonus/check',{});
        setEligible(data.eligible);setSubscribed(true);setPhase('ready');
        if(data.result)setResult(prizes.find(item=>item.id===data.result));
      }catch(error){setMessage(error.message);}
      finally{setBusy(false);}
      return;
    }
    if(checkMode==='error'){setMessage('Не удалось проверить подписку. Попробуй снова.');return;}
    if(checkMode==='missing'){setMessage('Пока не вижу подписку. Подпишись и проверь снова.');return;}
    setSubscribed(true);setMessage('Подписка подтверждена.');
    setPhase('ready');
  }

  async function open() {
    if(locked.current||!subscribed||busy)return;
    locked.current=true;
    let prize=result;
    if(!WINTER_API&&sample)prize=prizes.find(item=>item.id===sample);
    if(WINTER_API){
      setBusy(true);setMessage('');
      try{
        const data=await winterRequest('/bonus/open',{});
        prize=prizes.find(item=>item.id===data.result);
        if(!prize)throw new Error('Сервер не подтвердил результат. Попробуй снова.');
      }catch(error){setMessage(error.message);locked.current=false;setBusy(false);return;}
      setBusy(false);
    }
    if(!prize){
      const random=new Uint32Array(1);
      crypto.getRandomValues(random);
      const value=random[0]/4294967296*100;
      let total=0;
      prize=prizes.find(item=>(total+=item.chance)>value);
      try{localStorage.setItem(key,prize.id);}catch{
        setMessage('Не удалось сохранить результат на устройстве.');locked.current=false;return;
      }
    }
    const sequence=Array.from({length:27},(_,index)=>prizes[index%prizes.length]);
    sequence[24]=prize;
    setReel(sequence);setSpinning(false);
    setResult(prize);setPhase('opening');
    timer.current=setTimeout(()=>setSpinning(true),40);
  }
  useEffect(()=>{
    if(phase!=='opening'||!spinning)return;
    const finish=setTimeout(()=>{setPhase('result');locked.current=false;},matchMedia('(prefers-reduced-motion:reduce)').matches?50:4400);
    return()=>clearTimeout(finish);
  },[phase,spinning]);

  return <div className="winter-overlay" role="dialog" aria-modal="true" aria-labelledby="winter-bonus-title">
    <div className="winter-bonus-card">
      <button type="button" className="winter-gift-close" aria-label="Закрыть бонус" onClick={onClose}>×</button>
      {phase==='subscription'&&<div className="winter-bonus-robot"><YaabikRobot theme="dark" emotion="happy"/></div>}
      <small>ПОДАРОК ОТ ЯАБИКА</small>{WINTER_API&&<p className="small muted">Результат сохраняется. Выдача призов откроется позже.</p>}
      <h3 id="winter-bonus-title">{phase==='result'?result.title:phase==='ready'?'Подарок готов!':phase==='opening'?'Открываем подарок…':'Спасибо, что даришь тепло!'}</h3>
      {phase==='subscription'&&<>
        <p>Подпишись на канал студии, чтобы открыть подарок.</p>
        <a className="pub winter-channel-link" href="https://t.me/yab_just" target="_blank" rel="noopener noreferrer">Подписаться</a>
        <button disabled={busy} className="pub alt" onClick={check}>{busy?"Проверяем…":eligible?"Проверить снова":"Проверить доступ"}</button>
      </>}
      {phase==='ready'&&<><div className="winter-prize-result"><PrizeArt id="telegram"/></div><p>{result?'Твой подарок сохранён. Можно ещё раз посмотреть открытие.':'Подписка подтверждена. Яабик приготовил тебе один бесплатный подарок.'}</p><button disabled={busy} className="pub" onClick={open}>{busy?'Подтверждаем подарок…':result?'Посмотреть открытие':'Открыть подарок'}</button></>}
      {(phase==='opening'||phase==='result'&&reel.length>0)&&<div className="winter-bonus-opening">
        <div className="winter-prize-reel"><i className="winter-reel-pointer" aria-hidden="true"/>
          <div className={'winter-prize-track '+(spinning?'is-spinning':'')}>{reel.map((prize,index)=><div className={'winter-prize-tile'+(phase==='result'&&index===24?' prize-winner':'')} key={index}><PrizeArt id={prize.id}/></div>)}</div>
        </div>{phase==='opening'&&<p role="status">Выбираем подарок…</p>}
      </div>}
      {phase==='result'&&<>{reel.length===0&&<div className="winter-prize-result"><PrizeArt id={result.id}/></div>}<p>{result.copy}</p><button className="pub" onClick={onClose}>Вернуться к ёлке</button></>}
      {message&&phase!=='opening'&&<p role="status">{message}</p>}
      {WINTER_SERVER_PREVIEW&&<details className="winter-bonus-tools"><summary>Тестовая подписка</summary><p>Проверяется локальный сервер. Результат хранится в базе и не сбрасывается.</p><label>Ответ проверки<select value={checkMode} disabled={busy} onChange={event=>setCheckMode(event.target.value)}><option value="missing">Нет подписки</option><option value="ok">Подписан</option><option value="error">Ошибка проверки</option></select></label></details>}
      {!WINTER_API&&<details className="winter-bonus-tools"><summary>Настройки локального макета</summary>
        {result&&<p>Сохранённый результат: {result.title}. Повторный просмотр не разыгрывает приз заново.</p>}
        <label>Ответ проверки<select value={checkMode} onChange={event=>setCheckMode(event.target.value)}><option value="missing">Нет подписки</option><option value="ok">Подписан</option><option value="error">Ошибка проверки</option></select></label>
        <label>Показ результата<select value={sample} onChange={event=>setSample(event.target.value)}><option value="">Случайный · сохраняется</option>{prizes.map(prize=><option value={prize.id} key={prize.id}>{prize.title} · {prize.chance}%</option>)}</select></label>
        <button className="back" onClick={()=>{setPhase('subscription');setMessage('');}}>Вернуться к проверке</button>
        <button type="button" className="pub alt" disabled={phase==='opening'} onClick={()=>{
          try{localStorage.removeItem(key);}catch{setMessage('Не удалось сбросить тестовый результат.');return;}
          clearTimeout(timer.current);locked.current=false;setResult(null);setSample('');setReel([]);setSpinning(false);
          setPhase(subscribed?'ready':'subscription');setMessage('Начат новый тест. Шансы: 5% / 30% / 55% / 10%.');
        }}>Новый тестовый розыгрыш</button>
      </details>}
      <p className="winter-preview-note">Локальный макет. Подписка и призы демонстрационные.</p>
    </div>
  </div>;
}
