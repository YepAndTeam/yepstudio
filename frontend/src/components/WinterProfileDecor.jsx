export function WinterAvatarWreath(){
  return <svg className="winter-avatar-wreath" viewBox="0 0 100 100" shapeRendering="crispEdges" aria-hidden="true">
    <path d="M32 7h36v5h12v9h8v12h5v34h-5v12h-8v9H68v5H32v-5H20v-9h-8V67H7V33h5V21h8v-9h12z" fill="none" stroke="#183a2b" strokeWidth="5"/>
    {Array.from({length:16},(_,i)=><g key={i} transform={`rotate(${i*22.5} 50 50)`}>
      <path d="M43 8h3V3h3v5h3V2h3v7h5V6h3v6h-6v4H45v-3h-5V9h3z" fill={i%2?'#315d3f':'#244b35'}/>
      <path d="M46 8h3v4h-3zm7-3h2v6h-2zm4 6h4v2h-4z" fill="#67805a"/>
    </g>)}
    {[30,105,210,295].map(angle=><g key={angle} transform={`rotate(${angle} 50 50)`}><path d="M46 6h5v5h-5zm5 4h4v4h-4z" fill="#ad3941"/><path d="M47 6h2v2h-2z" fill="#eb9c78"/></g>)}
    <path d="M42 86h6v3h4v-3h6v9h-6v-2h-4v2h-6zm3 9h3v5h-5v-3h2zm7 0h3v2h2v3h-5z" fill="#a73540"/>
    <path d="M48 89h4v4h-4z" fill="#e5b882"/>
  </svg>;
}

export function WinterBannerGarland(){
  const colors=['#d95d55','#e6bc74','#86b792','#88a6bd'];
  const wire=Array.from({length:61},(_,i)=>{const x=i*10,u=(x%150)/150,y=Math.round((10+76*u*(1-u))/3)*3;return i?`H${x}V${y}`:`M${x} ${y}`;}).join('');
  return <svg className="winter-banner-garland" viewBox="0 0 600 66" preserveAspectRatio="none" shapeRendering="crispEdges" aria-hidden="true">
    <path d={wire} fill="none" stroke="#344e3b" strokeWidth="3"/>
    {Array.from({length:12},(_,i)=>{
      const x=25+i*50,u=(x%150)/150,y=10+76*u*(1-u);
      return <g key={i} style={{'--winter-bulb':colors[i%4]}} className="winter-banner-bulb">
        <path d={`M${x} ${y}v7`} stroke="#6e7757" strokeWidth="3"/>
        <path d={`M${x-4} ${y+5}h8v4h2v9h-2v3h-8v-3h-2v-9h2z`} fill="#1b2425"/>
        <rect x={x-3} y={y+9} width="6" height="10" fill={colors[i%4]}/>
        <rect x={x-2} y={y+10} width="2" height="5" fill="#fff0cf"/>
      </g>;
    })}
  </svg>;
}
