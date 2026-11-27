import {ACCESSORY_BY_ID} from '../yaabikAccessories';

export default function YaabikAccessoryArt({id,...props}) {
  const item=ACCESSORY_BY_ID[id];
  if(!item)return null;
  const {color,accent,dark,slot}=item;
  return <svg viewBox={slot==='patch'?'0 0 60 26':slot==='module'?'0 0 24 42':'0 0 40 40'} aria-hidden="true" shapeRendering="crispEdges" {...props}>
    {id==='signal'&&<><path d="M16 25h8v13h-8z" fill={dark}/><path d="M8 11h24v18H8z" fill={dark}/><path d="M7 9h24v16H7z" fill={color}/><path d="M9 11h20v3H9zM11 17h4v5h-4z" fill={accent}/><path d="M22 17h5v5h-5z" fill={dark}/></>}
    {id==='sprout'&&<><path d="M18 18h5v20h-5zM5 9h11v5h6v10H10v-5H5zM25 4h11v12h-5v6H20V12h5z" fill={dark}/><path d="M4 7h11v5h5v10H9v-5H4zM24 3h11v11h-5v6H20v-9h4z" fill={color}/><path d="M7 9h6v4H7zM27 5h6v4h-6zM19 26h3v9h-3z" fill={accent}/></>}
    {id==='orbit'&&<><path d="M17 25h6v13h-6zM5 15h30v8h-5v5H10v-5H5z" fill={dark}/><path d="M4 13h30v7h-5v5H9v-5H4z" fill={color}/><path d="M8 14h22v3H8zM18 5h3v13h-3z" fill={accent}/><path d="M16 3h7v5h-7z" fill={accent}/></>}
    {slot==='patch'&&<><rect x="2" y="2" width="56" height="22" rx="2" fill={dark}/><rect x="5" y="5" width="50" height="16" fill={color}/><path d="M8 4h3m5 0h3m5 0h3m5 0h3m5 0h3m5 0h3M8 22h3m5 0h3m5 0h3m5 0h3m5 0h3m5 0h3" stroke={accent}/></>}
    {id==='studio_patch'&&<><path d="M10 8h3v4h4V8h3v5h-3v5h-4v-5h-3zM24 18V8h10v10h-3v-3h-4v3zm3-6h4V9h-4zM38 8h9v3h3v4h-3v3h-9zm3 3v4h4v-4z" fill={dark}/></>}
    {id==='tape_patch'&&<><path d="M15 7h30v13H15z" fill={dark}/><path d="M19 10h22v5H19z" fill={accent}/><path d="M21 10h4v5h-4zm14 0h4v5h-4zM25 18h10" stroke={color} strokeWidth="2"/></>}
    {id==='arcade_patch'&&<><path d="M21 7h6v3h6V7h6v3h3v5h-6v3h-3v3h-6v-3h-3v-3h-6v-5h3z" fill={dark}/><path d="M23 9h3v3h-3z" fill={accent}/></>}
    {slot==='module'&&<><path d="M4 3h17v35H4z" fill={dark}/><rect x="2" y="2" width="17" height="34" rx="2" fill={color}/><path d="M4 4h13v3H4zM4 32h13v2H4z" fill={accent}/><rect x="4" y="10" width="13" height="19" rx="1" fill={dark}/><path d="M7 37h8v4H7z" fill={dark}/></>}
    {id==='equalizer'&&<path d="M6 17h2v9H6zm4-4h2v13h-2zm4 7h2v6h-2z" fill={accent}/>}
    {id==='nightlight'&&<><path d="M7 12h7v14H7z" fill={accent}/><path d="M5 16h11v2H5zm0 5h11v2H5z" fill={color}/></>}
    {id==='postbox'&&<><path d="M5 14h11v10H5z" fill={accent}/><path d="m5 14 5 5 6-5" stroke={dark} fill="none" strokeWidth="2"/></>}
  </svg>;
}

export function YaabikAccessoryLayers({accessories={}}) {
  return <g className="yaabik-accessories" pointerEvents="none">
    {accessories.antenna&&<YaabikAccessoryArt id={accessories.antenna} className="yaabik-accessory-antenna" x="52" y="14" width="26" height="32"/>}
    {accessories.patch&&<YaabikAccessoryArt id={accessories.patch} x="27" y="99" width="49" height="19"/>}
    {accessories.module&&<YaabikAccessoryArt id={accessories.module} className="yaabik-accessory-module" x="100" y="58" width="19" height="35"/>}
  </g>;
}
