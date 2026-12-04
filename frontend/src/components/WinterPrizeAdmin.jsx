import {useEffect,useState} from 'react';
import {winterRequest} from '../winterClient';

export default function WinterPrizeAdmin({onBack}){
  const [items,setItems]=useState([]),[offset,setOffset]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    let active=true;setBusy(true);setError('');
    winterRequest('/admin/prizes?limit=50&offset='+offset).then(data=>{if(active)setItems(data.items);})
      .catch(error=>{if(active)setError(error.message);}).finally(()=>{if(active)setBusy(false);});
    return()=>{active=false;};
  },[offset,revision]);
  async function mark(item){
    setBusy(true);setError('');
    try{
      await winterRequest('/admin/prizes/status',{user_id:Number(item.user_id),status:item.status==='sent'?'pending':'sent'});
      setRevision(value=>value+1);
    }catch(error){setError(error.message);setBusy(false);}
  }
  return <section className="winter-prize-admin"><button className="back" onClick={onBack}>‹ Профиль</button>
    <h2>Новогодние призы</h2><p className="small muted">Личный список. Здесь только ручные подарки и открытки от Беки. Изменение статуса ничего не отправляет.</p>
    {error&&<p role="alert">{error}</p>}
    {!items.length&&!busy&&!error&&<div className="card">Ручных призов пока нет.</div>}
    {items.map(item=><article className="card" key={item.user_id}><strong>{item.name}</strong><p className="small muted">{item.username?'@'+item.username+' · ':''}ID {item.user_id}</p>
      <h3>{item.prize==='telegram'?'Подарок Telegram':'Личная открытка от Беки'}</h3>
      <p>{item.status==='sent'?'Отправлено':'К отправке'}</p>
      <button disabled={busy} className="pub alt" onClick={()=>mark(item)}>{item.status==='sent'?'Вернуть в «К отправке»':'Отметить отправленным'}</button></article>)}
    <div className="winter-own-postcards"><button disabled={busy||offset===0} onClick={()=>setOffset(value=>Math.max(0,value-50))}>Назад</button><button disabled={busy||items.length<50} onClick={()=>setOffset(value=>value+50)}>Дальше</button><button disabled={busy} onClick={()=>setRevision(value=>value+1)}>Обновить</button></div>
  </section>;
}
