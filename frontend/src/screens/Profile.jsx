import {WINTER_EVENT,WINTER_API,WINTER_SERVER_PREVIEW,WINTER_TEST_USER} from '../winterEvent';
import {WinterAvatarWreath,WinterBannerGarland} from '../components/WinterProfileDecor';
import WinterPrizeAdmin from '../components/WinterPrizeAdmin';
import WinterBonus from '../components/WinterBonus';
import ProfileMedia, {useProfileMedia} from './ProfileMedia';
import {tg} from '../tg';
import PlayerName from '../components/PlayerName';
import PartyAdmin from '../components/PartyAdmin';
import {lazy,Suspense,useRef,useState} from 'react';
import {useStore} from '../store';
import {Loading} from '../components/Common';
import {JeraIcon} from '../components/JeraIcon';
import TournamentAdmin from '../components/TournamentAdmin';
import AdminWallet from '../components/AdminWallet';
import RecordsAdmin from '../components/RecordsAdmin';
import DailyReward from '../components/DailyReward';
import Achievements from '../components/Achievements';
import Accounting from '../components/Accounting';
import Performance from '../components/Performance';
import ThemeBox from './ThemeBox';
import Settings from './Settings';
import Shop from './Shop';
const YaabikWardrobe=lazy(()=>import('./YaabikWardrobe'));
const Findings=lazy(()=>import("./Findings"));
const DiscAvatar=lazy(()=>import('../components/DiscAvatar'));
const DiscCollection=lazy(()=>import('./DiscCollection'));
export default function Profile({initialSection}){
 const {me:m,loadMe}=useStore();const [tab,setTab]=useState(initialSection||'profile'),[rewardOpen,showReward]=useState(false);
 const cassetteNotice=useRef(null);
 const [media,setMedia]=useProfileMedia(m?.id);
 const telegramPhoto=tg?.initDataUnsafe?.user?.photo_url;
 const avatarFallback=typeof telegramPhoto==='string'&&telegramPhoto.startsWith('https://')?telegramPhoto:null;
 if(!m)return <Loading/>;
 const letter=(m.first_name||'?').slice(0,1);
 const avatar=media?.images?.avatar||avatarFallback;
 const banner=media?.images?.banner;
 const back=()=>setTab('profile');
 if(tab==='edit-profile')return <ProfileMedia badge={m.studio_badge} onChooseBadge={()=>setTab('profile-titles')} media={media} onBack={back} avatarFallback={avatarFallback} letter={letter} onChange={(kind,url)=>setMedia(current=>({...current,images:{...current?.images,[kind]:url}}))}/>;
 if(tab==='theme-box')return <ThemeBox jera={m.jera} onBack={back}/>;
 if(tab==='discs')return <Suspense fallback={<Loading/>}><DiscCollection key="shelf" mode="shelf" onBack={()=>setTab('inventory')} backLabel="Инвентарь" onOpenPlayer={()=>setTab('dvd')}/></Suspense>;
 if(tab==='dvd')return <Suspense fallback={<Loading/>}><DiscCollection key="player" onBack={back} onOpenShelf={()=>setTab('discs')}/></Suspense>;
 if(tab==='wardrobe')return <Suspense fallback={<Loading/>}><YaabikWardrobe onBack={()=>setTab('inventory')}/></Suspense>;
 if(tab==='profile-titles')return <Suspense fallback={<Loading/>}><Findings initialFilter="badge" backLabel="Редактирование профиля" onBack={()=>setTab('edit-profile')}/></Suspense>;
 if(tab==='findings')return <Suspense fallback={<Loading/>}><Findings onBack={()=>setTab('inventory')} onOpenWardrobe={()=>setTab('wardrobe')}/></Suspense>;
 if(tab==='inventory')return <section className="inventory-page"><button className="back" onClick={back}>‹ Профиль</button><h2>Инвентарь</h2><p className="small muted">Твои коллекции — в одном месте.</p><div className="inventory-grid"><button className="card inventory-entry" onClick={()=>setTab('wardrobe')}><b>Облик Яабика</b><small>Антенны, нашивки и модули</small><span>Открыть примерочную ›</span></button><button className="card inventory-entry" onClick={()=>setTab('findings')}><b>Находки Бековича</b><small>Жетоны, флешки, купоны и другие предметы</small><span>Открыть сумку ›</span></button><button className="card inventory-entry" onClick={()=>cassetteNotice.current.showModal()}><span className="inventory-cassette" aria-hidden="true"><i/><i/></span><b>Кассеты</b><small>Темы и оформление</small><span>На обновлении</span></button><button className="card inventory-entry" onClick={()=>setTab('discs')}><span className="inventory-disc" aria-hidden="true"/><b>DVD-диски</b><small>Игры и редкие издания</small><span>Открыть коллекцию ›</span></button></div>
 <dialog ref={cassetteNotice} className="cassette-update-dialog" aria-labelledby="cassette-update-title" onClick={event=>{if(event.target===event.currentTarget)event.currentTarget.close();}}>
   <div><h3 id="cassette-update-title">Идёт обновление</h3><p>Кассеты временно недоступны. Светлую и тёмную темы можно выбрать в настройках.</p>
   <form method="dialog"><button className="pub">Понятно</button></form></div>
 </dialog></section>;
 if(tab==='settings')return <Settings onBack={back}/>;
 if(tab==='performance'&&m.role==='admin')return <Performance onBack={()=>setTab('admin')}/>;
 if(tab==='accounting'&&m.role==='admin')return <Accounting local={import.meta.env.DEV} onBack={()=>setTab('admin')}/>;
 if(WINTER_API&&tab==='winter-prizes')return <WinterPrizeAdmin onBack={back}/>;
 if(WINTER_API&&tab==='winter-bonus')return <WinterBonus userId={WINTER_SERVER_PREVIEW?WINTER_TEST_USER:m.id} onClose={back}/>;
 if(tab==='shop')return <><button className="back" onClick={back}>‹ Профиль</button><Shop jera={m.jera||0}/></>;
 if(tab==='achievements')return <><button className="back" onClick={back}>‹ Профиль</button><h2>Достижения</h2><Achievements/></>;
 if(tab==='admin'&&m.role==='admin')return <><button className="back" onClick={back}>‹ Профиль</button><h2>Управление студией</h2><button className="card profile-menu-row" onClick={()=>setTab('accounting')}><span>Бухгалтерия</span><span>›</span></button><button className="card profile-menu-row" onClick={()=>setTab('performance')}><span>Быстродействие</span><span>›</span></button><PartyAdmin/><TournamentAdmin/><AdminWallet/><RecordsAdmin onUpdated={loadMe}/></>;
 return <section className="profile-hub"><div className="profile-hero profile-cover">
   <div className="profile-cover-banner">{banner&&<img className="profile-banner" src={banner} crossOrigin="anonymous" alt=""/>}{WINTER_EVENT&&<WinterBannerGarland/>}</div>
   <div className="profile-cover-info">
     <div className={WINTER_EVENT?'winter-profile-portrait':'profile-portrait'}><Suspense fallback={<div className="ava">{letter}</div>}><DiscAvatar image={avatar} disc={m.disc_equipment?.active} letter={letter}/></Suspense>{WINTER_EVENT&&<WinterAvatarWreath/>}</div>
     <div className="profile-identity">
       <h2><PlayerName userId={m.id} name={m.first_name}/></h2>
       {m.username&&<small className="muted">@{m.username}</small>}
     </div>
   </div>
 </div>{WINTER_API&&<><button className="card profile-menu-row" onClick={()=>setTab('winter-bonus')}><span>Подарок от Яабика</span><span>›</span></button>{(WINTER_SERVER_PREVIEW?WINTER_TEST_USER==='910001':m.role==='admin')&&<button className="card profile-menu-row" onClick={()=>setTab('winter-prizes')}><span>Новогодние призы · управление</span><span>›</span></button>}</>}<button className="card profile-menu-row" onClick={()=>setTab('edit-profile')}><span>Редактировать профиль</span><span aria-hidden="true">›</span></button><div className="card profile-reward"><button className="profile-menu-row" onClick={()=>showReward(v=>!v)} aria-expanded={rewardOpen}><span><b>Ежедневная награда</b><small className="muted">{m.daily_reward?.awarded?'Начислено сегодня':'Награда за сегодня получена'}</small></span><b>+{m.daily_reward?.amount||25} Йер {rewardOpen?'⌃':'⌄'}</b></button>{rewardOpen&&<DailyReward userId={m.id} reward={m.daily_reward} refresh={loadMe}/>}</div><div className="profile-shortcuts">{[['inventory','Инвентарь','Кассеты и DVD-коллекция'],['achievements','Достижения','Прогресс и награды'],['dvd','DVD-плеер','Открыть новый диск'],['settings','Настройки','Управление, звук и помощь']].map(([id,title,description])=><button className="card profile-shortcut" key={id} onClick={()=>setTab(id)}><b>{title}</b><small>{description}</small><span aria-hidden="true">↗</span></button>)}</div><section className="card profile-menu">{[['shop','Магазин'],...(m.role==='admin'?[['admin','Управление студией']]:[])].map(([id,title])=><button className="profile-menu-row" key={id} onClick={()=>setTab(id)}><span>{title}</span>{id==='shop'?<span className="profile-wallet-inline"><JeraIcon size={16}/>{m.jera||0} Йер</span>:<span>›</span>}</button>)}</section>{WINTER_EVENT&&<section className="card"><h3>Разделы студии</h3>{['Сообщество','Студия','Яабик'].map(name=><div className="profile-menu-row" key={name}><span>{name}</span><small className="muted">Временно недоступно</small></div>)}</section>}</section>;
}
