import StudioLoading from '../components/StudioLoading';
import DiscPlay from './DiscPlay';
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api } from "../api";
import { useStore } from "../store";
import { shareLink } from "../share";
import { nyanSfx } from "../nyanSfx";
import { tetrisSfx } from "../tetrisSfx";
import TasksDialog from "../components/TasksDialog";
import Leaderboard from "../components/Leaderboard";
import NyanRunner from "../components/NyanRunner";
import { Chip } from "../components/Common";
import { LinkIcon, KeyIcon } from "../components/Icons";
import Dino from "./Dino";
import Flappy from "./Flappy";
import Snake from "./Snake";
import Tetris from "./Tetris";
import { tg } from "../tg";
import Chess from "./Chess";
import Checkers from "./Checkers";
import Hell from "./Hell";
import Doom from "./Doom";
import Drive from "./Drive";

const Mafia=lazy(()=>import('./Party').then(m=>({default:props=><m.default {...props} kind="mafia"/>})));
const Bunker=lazy(()=>import('./Party').then(m=>({default:props=><m.default {...props} kind="bunker"/>})));
const Garden=lazy(()=>import('./Garden'));
const GARDEN={id:'garden',title:'Сад Яабика',View:Garden};
const Fishing=lazy(()=>import('./Fishing'));
const FISHING={id:'fishing',title:'Рыбалка',View:Fishing};
// Казуальные: играешь один, борешься за рекорд
const CASUAL = [
  { id: "drive", title: "После полуночи", hint: "Обгоняй поток и собирай монетки", View: Drive },
  { id: "dino", title: "Дино", hint: "Прыгай через кактусы и птиц", View: Dino },
  { id: "flappy", title: "Flappy", hint: "Пролетай между труб", View: Flappy },
  { id: "snake", title: "Змейка", hint: "Ешь и расти, не врезайся", View: Snake },
  { id: "tetris", title: "Тетрис", hint: "Собирай линии", View: Tetris },
  { id: "hell", title: "Ад", hint: "Стреляй в демонов 3D", View: Hell },
];

// Состязания: партия против другого участника. View: null = пока заглушка "Скоро"
const VERSUS = [
  {id:"mafia",title:"Мафия",hint:"Твой Яабик за ночным столом · от 4 игроков",View:Mafia},
  {id:"bunker",title:"Бункер",hint:"Совет убежища · кто останется?",View:Bunker},
  { id: "chess", title: "Шахматы", hint: "Партия с другом", View: Chess },
  { id: "checkers", title: "Шашки", hint: "Партия с другом", View: Checkers },
];

// Секретные: без рекордов и без кнопки "поделиться"
const SECRET = [
  { id: "doom", title: "Doom", hint: "Ты нашёл секрет", View: Doom },
];

const ALL = [GARDEN,FISHING,...CASUAL, ...VERSUS, ...SECRET];

const SECRET_KEY = "secret_unlocked";
const SECRET_CODE = "10719";
const readUnlocked = () => {
  try {
    return localStorage.getItem(SECRET_KEY) === "1";
  } catch {
    return false;
  }
};

// Сколько осталось до конца недели: "3 д 5 ч" / "5 ч" / "скоро"
function timeLeft(iso) {
  const ms = new Date(iso) - Date.now();
  if (ms <= 0) return "скоро";
  const d = Math.floor(ms / 86400000);
  const h = Math.floor(ms / 3600000) % 24;
  return d > 0 ? `${d} д ${h} ч` : `${h} ч`;
}

export default function Game({ initial,onGardenBack,onImmersiveChange }) {
  const { me, theme, loadMe } = useStore();
  const [goals,setGoals]=useState(false),[discMode,setDiscMode]=useState(false);
  const [initGame, initArg] = (initial || "").split(/_(.+)/); // "chess_12" -> "chess", "12"
  const inSecret = SECRET.some((g) => g.id === initGame);

  const [arg, setArg] = useState(initArg || null);
  const [game, setGame] = useState(
    ALL.some((g) => g.id === initGame && g.View) ? initGame : null
  );
  const [section, setSection] = useState(
    inSecret ? "secret" : VERSUS.some((g) => g.id === initGame) ? "versus" : "casual"
  );
  const [unlocked, setUnlocked] = useState(() => inSecret || readUnlocked());
  const [board, setBoard] = useState(CASUAL[0].id);
  const [scope, setScope] = useState("week"); // "week" | "all"
  const [tops, setTops] = useState({});
  const [topsLoading,setTopsLoading]=useState(true),[topsError,setTopsError]=useState(false),topsRequest=useRef(0);

  useLayoutEffect(()=>{onImmersiveChange?.(Boolean(game||discMode));return()=>onImmersiveChange?.(false);},[game,discMode,onImmersiveChange]);

  // ввод секретного кода
  const [showCode, setShowCode] = useState(false);
  const [code, setCode] = useState("");

  const tryCode = (v) => {
    setCode(v);
    // "?10719?" и "10719" считаются одним и тем же кодом
    const clean = v.replace(/[^0-9]/g, "");
    if (clean === SECRET_CODE) {
      try { localStorage.setItem(SECRET_KEY, "1"); } catch {}
      try { tg.HapticFeedback?.notificationOccurred?.("success"); } catch {}
      setCode("");
      setShowCode(false);
      setUnlocked(true);
      setSection("secret");
    }
  };

  const onKey = () => {
    if (unlocked) setSection("secret");
    else setShowCode((v) => !v);
  };

  const loadTops = async()=>{
    const token=++topsRequest.current;setTopsLoading(true);setTopsError(false);
    const entries=await Promise.all(CASUAL.map(g=>api(`/game/top?game=${g.id}&scope=${scope}`).then(r=>[g.id,r]).catch(()=>[g.id,null])));
    if(token!==topsRequest.current)return;
    setTops(Object.fromEntries(entries));setTopsError(entries.some(([,value])=>value===null));setTopsLoading(false);
  };
  useEffect(()=>()=>{topsRequest.current++;},[]);

  useEffect(() => {
    if (!game) loadTops();
  }, [game, scope]);

  useEffect(() => {
    if (!game) {
      nyanSfx.stop();
      tetrisSfx.stop();
    }
    return () => {
      nyanSfx.stop();
      tetrisSfx.stop();
    };
  }, [game]);

  if(discMode)return <DiscPlay games={CASUAL} onBack={()=>setDiscMode(false)}/>;
  const current = ALL.find((g) => g.id === game);
  if (current?.View) {
    const View = current.View;
    return (
      <>
        <Suspense fallback={<StudioLoading compact label="Готовим игру…"/>}><View
          onBack={() => {
            if(current.id==='garden'&&arg==='yaabik'&&onGardenBack){onGardenBack();return;}
            setGame(null);
            setArg(null);
            void loadMe();
          }}
          arg={arg}
          {...(current.id==='fishing'?{userId:me?.id,backLabel:'Игры'}:{})}
        /></Suspense>
        {theme === "nyan" && <NyanRunner />}
      </>
    );
  }

  if(topsLoading)return <StudioLoading label="Готовим игры и рекорды…"/>;
  const shown = CASUAL.find((g) => g.id === board);
  const shownTop = tops[shown.id];

  const tile = (g, withBest, canShare = true) => {
    const soon = !g.View;
    // The displayed record follows the selected leaderboard scope.
    const best = withBest ? tops[g.id]?.my_best ?? 0 : 0;
    const text =
      best > 0
        ? `Мой рекорд в «${g.title}»: ${best}. Сможешь побить?`
        : `Сыграем в «${g.title}»?`;
    return (
      <div key={g.id} className={`gtile ${soon ? "soon" : ""}`}>
        <button
          type="button"
          className="topic gp"
          disabled={soon}
          onClick={() => setGame(g.id)}
        >
          <div className="title">{g.title}</div>
          <div className="prev">{g.hint}</div>
          <div className="foot">
            {soon ? (
              <span className="badge">Скоро</span>
            ) : (
              withBest && <span>{tops[g.id]?'Рекорд: '+best:'Рекорд недоступен'}</span>
            )}
          </div>
        </button>
        {!soon && canShare && (
          <button
            type="button"
            className="snd"
            aria-label="Поделиться ссылкой"
            onClick={() => shareLink(`game_${g.id}`, text)}
          >
            <LinkIcon />
          </button>
        )}
      </div>
    );
  };

  // кнопка-ключ в стиле чипов
  const keyChip = (
    <button
      type="button"
      className={`chip key ${section === "secret" || showCode ? "on" : ""}`}
      aria-label="Секретное"
      onClick={onKey}
    >
      <span>
        <KeyIcon />
      </span>
    </button>
  );

  const codeInput = showCode && !unlocked && (
    <input
      type="text"
      inputMode="numeric"
      autoFocus
      value={code}
      onChange={(e) => tryCode(e.target.value)}
      placeholder="Введите код"
      autoComplete="off"
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
    />
  );

  return (
    <>
      <div className="fhead">
        <h2>Игры</h2><button className="pub alt goals-trigger" onClick={()=>setGoals(true)}>Задания</button>
      </div>

      {topsError&&<div className="card small" role="status">Часть рекордов не загрузилась. <button className="back" onClick={loadTops}>Повторить</button></div>}
      <div className="filters">
        <div className="seg">
          <button
            type="button"
            className={section === "casual" ? "on" : ""}
            onClick={() => setSection("casual")}
          >
            Казуальные
          </button>
          <button
            type="button"
            className={section === "versus" ? "on" : ""}
            onClick={() => setSection("versus")}
          >
            Состязания
          </button>
        </div>
      </div>

      {section === "casual" && (
        <>
          <button className="card profile-menu-row disc-play-trigger" onClick={()=>setDiscMode(true)}><span><b>Игры с дисками</b><small>Отдельный режим с эффектами из инвентаря</small></span><span>›</span></button><button className="card profile-menu-row garden-entry" onClick={()=>{setArg(null);setGame('garden');}}><span><b>Сад Яабика</b><small>Маленькая теплица · сажай и собирай урожай</small></span><span>↗</span></button><button type="button" className="card profile-menu-row garden-entry" onClick={()=>{setArg(null);setGame('fishing');}}>
            <span><b>{FISHING.title}</b><small>{'Пруд Яабика · лови рыбу и улучшай удочку'}</small></span>
            <span aria-hidden="true">›</span>
          </button><div className="ggrid">{CASUAL.map((g) => tile(g, true))}</div>

          {topsError&&<div className="card small" role="status">Часть рекордов не загрузилась. <button className="back" onClick={loadTops}>Повторить</button></div>}
      <div className="filters">
            <div className="seg">
              <button
                type="button"
                className={scope === "week" ? "on" : ""}
                onClick={() => setScope("week")}
              >
                Неделя
              </button>
              <button
                type="button"
                className={scope === "all" ? "on" : ""}
                onClick={() => setScope("all")}
              >
                За всё время
              </button>
            </div>
          </div>

          {topsError&&<div className="card small" role="status">Часть рекордов не загрузилась. <button className="back" onClick={loadTops}>Повторить</button></div>}
      <div className="filters">
            <div className="chips scroll">
              {CASUAL.map((g) => (
                <Chip
                  key={g.id}
                  label={g.title}
                  on={board === g.id}
                  onClick={() => setBoard(g.id)}
                />
              ))}
              {keyChip}
            </div>
            {codeInput}
          </div>

          {scope === "week" && shownTop?.ends_at && (
            <div className="small muted" style={{ padding: "0 4px 8px" }}>
              До сброса: {timeLeft(shownTop.ends_at)}
            </div>
          )}

          <p className="small muted">{scope === "week" ? "Призы недели: 1-е — 1000 · 2-е — 750 · 3-е — 500 · 4-е — 350 · 5-е — 250 · 6–10-е — 100 Йер." : "Побей общий рекорд — получи 1000 Йер. Свой общий рекорд нужно улучшить минимум на 10%; чужой — строго превысить."}</p>
          <Leaderboard
            title={`${shown.title} — ${scope === "all" ? "за всё время" : "рекорды недели"}`}
            data={shownTop} failed={topsError&&shownTop===null}
            meId={me?.id}
          />
        </>
      )}

      {section === "versus" && <div className="ggrid">{VERSUS.map((g) => tile(g, false))}</div>}
      {goals&&<TasksDialog onClose={()=>setGoals(false)}/>}

      {section === "secret" && unlocked && (
        <>
          <div className="ggrid">{SECRET.map((g) => tile(g, false, false))}</div>

          {topsError&&<div className="card small" role="status">Часть рекордов не загрузилась. <button className="back" onClick={loadTops}>Повторить</button></div>}
      <div className="filters">
            <div className="chips scroll">{keyChip}</div>
          </div>
        </>
      )}
    </>
  );
}
