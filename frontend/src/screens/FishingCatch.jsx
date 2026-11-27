const sprites = {
  'Карась': {
    shape:'M8 18h4v-4h7v-3h13v3h7v4h5v5h-5v4h-7v3H19v-3h-7v-4H8l-6 4v-14z',
    fin:'M20 13l5-8h8l4 9zM25 27h10l-5 7h-8z', color:'#c59757', light:'#e8c988', dark:'#80613c',
  },
  'Окунь': {
    shape:'M10 17h7v-4h16v2h8v4h5v5l-8 4H18l-8-5-8 4 3-7-3-7z',
    fin:'M17 15l3-8 4 4 4-7 4 9 4-3 4 7zm7 12h11l-5 7h-7z', color:'#92a659', light:'#c8d68d', dark:'#465937',
    marks:'M20 14h3v8h-3zm7-1h3v10h-3zm7 2h3v8h-3z',
  },
  'Лунная щука': {
    shape:'M10 18h10v-3h18l3 3h9v6H37l-5 3H19l-9-3-8 6 3-9-3-9z',
    fin:'M12 18l4-7h8l4 4zm12 8h9l-4 5h-8z', color:'#6898ac', light:'#b4e4e1', dark:'#375769',
    marks:'M19 19h3v2h-3zm6-2h4v2h-4zm3 6h4v2h-4zm6-4h3v2h-3z',
  },
  'Зеркальный карп': {
    shape:'M9 17h7v-5h6v-3h13v3h7v5h5v9h-7v5H20v-4H9l-7 5 3-11-3-8z',
    fin:'M19 13l4-9h12l5 9zm6 15h12l-4 7H22z', color:'#b5a4c9', light:'#f3d9a9', dark:'#655774',
    marks:'M22 14h5v4h-5zm7 3h6v4h-6zm-8 6h5v4h-5zm13 0h5v4h-5z',
  },
  'Импульсный окунь': {
    shape:'M9 17h7v-5h19v3h7v4h6v7h-9v4H18v-4H9l-7 4v-16z',
    fin:'M17 14l5-8h9l6 8zm8 14h11l-5 7h-10z', color:'#618f87', light:'#92ffd7', dark:'#253e48',
    marks:'M17 17h7v2h-5v7h-2zm9 0h4v10h-4zm6 2h5v2h-5z',
  },
  'Сигнальный угорь': {
    shape:'M3 25h7v-4h8v4h8v-5h8v-5h11v3h6v7H38v5H28v4H16v-4H8v3H3z',
    fin:'M27 22l8-12h7v6zm-4 9h11l-5 6h-9z', color:'#9a6bb7', light:'#f4baff', dark:'#482a67',
    marks:'M12 25h5v3h-5zm9 2h5v3h-5zm9-4h4v3h-4zm6-4h3v3h-3z',
  },
  'Осётр RX-01': {
    shape:'M10 17h8v-4h9v-3h10v4h6v4h8v5H40v5H20v-4H10l-8 6 4-10-4-10z',
    fin:'M18 16l3-9h4l3 5 5-9 6 11zm7 11h13l-7 8h-8z', color:'#799aa8', light:'#ffde91', dark:'#293746',
    marks:'M19 15h5v4h-5zm7-1h5v5h-5zm7 1h5v4h-5zm-12 7h4v3h-4zm6 0h8v3h-8z',
  },
};

export function FishingSprite({name,...props}) {
  const sprite = sprites[name];
  return <svg viewBox="0 0 54 38" shapeRendering="crispEdges" aria-hidden="true" {...props}>
      <path d={sprite.fin} fill={sprite.dark}/>
      <path d={sprite.shape} fill={sprite.color} stroke={sprite.dark} strokeWidth="2"/>
      <path d="M14 21h5v3h17v3H19l-5-3z" fill={sprite.light}/>
      {sprite.marks&&<path d={sprite.marks} fill={sprite.dark} opacity=".7"/>}
      <path d="M38 17h5v5h-5z" fill="#f7f1dc"/>
      <path d="M40 18h3v3h-3z" fill="#242329"/>
    </svg>;
}

export default function FishingCatch({fish,showReward=true,count}) {
  return <div className="fishing-catch" role={count===undefined&&showReward?'status':undefined}>
    <FishingSprite name={fish.name}/>
    <div><small>{fish.rarity} рыба</small><strong>{fish.name}</strong>{showReward&&<span>+{fish.reward} опыта рыбалки</span>}{count!==undefined&&<span>Поймано: {count}</span>}</div>
  </div>;
}
