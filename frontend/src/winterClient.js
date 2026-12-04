import {WINTER_TEST_USER,WINTER_SERVER_PREVIEW} from './winterEvent';
import {tg} from './tg';
const base=WINTER_SERVER_PREVIEW?'http://127.0.0.1:8094/api/winter':'/api/winter';
const authHeaders=()=>WINTER_SERVER_PREVIEW?{'X-Winter-Test-User':WINTER_TEST_USER}:{'X-Init-Data':tg?.initData||(import.meta.env.DEV?'dev':'')};
export async function winterRequest(path='',body) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),10000);
  try {
    const response=await fetch(base+path,{
      method:body?'POST':'GET',
      headers:{'Content-Type':'application/json',...authHeaders()},
      body:body?JSON.stringify(body):undefined,signal:controller.signal,
    });
    const data=await response.json();
    if(!response.ok)throw new Error(typeof data.detail==='string'?data.detail:'Не удалось сохранить действие');
    return data;
  } finally {clearTimeout(timer);}
}
export function winterSnapshot(data,personalKey,metadata={}) {
  const gifts=data.gifts.map(gift=>({...gift,...data.my_cards.find(card=>card.id===gift.id)}));
  return {people:{[personalKey]:{...metadata,taps:data.taps,treeTaps:data.tree_taps}},
    energy:data.energy,at:Date.now(),unlocked:data.unlocked,gifts,
    leaderboard:data.leaderboard,myContribution:data.my_contribution,closed:data.closed,cardsEnabled:data.cards_enabled};
}

export async function winterUploadPhoto(file) {
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),20000);
  try {
    const response=await fetch(base+'/photos',{
      method:'POST',headers:{'Content-Type':file.type,...authHeaders()},
      body:file,signal:controller.signal,
    });
    const data=await response.json();
    if(!response.ok)throw new Error(data.detail||'Не удалось загрузить фото');
    return data.photo_id;
  } finally {clearTimeout(timer);}
}

export async function winterPhotoBlob(photoId,signal) {
  const response=await fetch(base+'/photos/'+encodeURIComponent(photoId),{
    headers:{...authHeaders()},signal,
  });
  if(!response.ok)throw new Error('Не удалось открыть сохранённое фото');
  return response.blob();
}
