import {useCallback,useEffect,useSyncExternalStore} from 'react';
import {publicBadgeCache} from '../publicBadges';
import './PlayerName.css';
export function PlayerTitle({badge}) {
 const title=badge&&[badge.prefix,badge.title].filter(Boolean).join(' ');
 if(!title)return null;
 return <span className="player-title-screen" data-finish={badge.finish} title={title} aria-label={'Титул: '+title}>{title}</span>;
}
export default function PlayerName({userId,name,showTitle=true}){
 const id=Number(userId),subscribe=useCallback(fn=>publicBadgeCache.subscribe(id,fn),[id]),snapshot=useCallback(()=>publicBadgeCache.get(id),[id]);
 const badge=useSyncExternalStore(subscribe,snapshot,()=>null);
 useEffect(()=>{if(showTitle)publicBadgeCache.ensure(id);},[id,showTitle]);
 return <span className="player-name"><span className="player-name-label">{name||'Игрок'}</span>{showTitle&&<PlayerTitle badge={badge}/>}</span>;
}
