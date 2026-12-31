import { memo } from 'react'

// An abstract bilateral engraving. Decorative, never a scan or an outcome chart.
export const Fibers = memo(function Fibers() {
  const strands = Array.from({ length: 42 }, (_, i) => i / 41)
  return <svg viewBox="0 0 520 240" className="fibers" aria-hidden="true" fill="none">
    <defs>
      <linearGradient id="ink" x1="0" x2="1" y1=".1" y2=".75">
        <stop stopColor="var(--teal)" />
        <stop offset=".53" stopColor="var(--blue)" />
        <stop offset="1" stopColor="var(--violet)" />
      </linearGradient>
      <g id="bundle" strokeWidth=".8">
        {strands.map(t => <path key={t} opacity={.35 + .55 * Math.cos(t * 7)**2}
          d={`M ${257 - 18*t} ${211 - 35*t}
             C ${247 - 30*t} ${157 - 82*t} ${87 + 177*t} ${194 + 45*t} ${99 + 102*t} ${114 + 41*t}
             C ${105 + 67*t} ${66 - 79*t} ${161 + 65*t} ${97 - 118*t} ${182 + 57*t} ${40 + 12*t}
             C ${206 + 33*t} ${-15 + 109*t} ${259 + 43*t} ${29 + 149*t} ${259 - 23*t} ${73 + 72*t}`} />)}
        {strands.slice(0, 30).map(t => <path key={t} opacity=".56"
          d={`M 258 ${219 - 20*t} C ${242 - 28*t} 176 ${181 - 55*t} ${248-105*t} ${144+44*t} ${178-72*t}
            S ${172 + 63*t} ${48+49*t} 267 ${115+51*t}`} />)}
      </g>
    </defs>
    <g stroke="var(--subtle)" strokeWidth=".7" opacity=".45">
      <ellipse cx="260" cy="122" rx="227" ry="72" transform="rotate(-14 260 122)" strokeDasharray="2 4"/>
      <ellipse cx="260" cy="122" rx="200" ry="91" transform="rotate(13 260 122)" strokeDasharray="2 4"/>
      <path d="M5 122H515M260 0V240" strokeDasharray="8 6 1 6" />
      <path d="M78 20h12m-6-6v12m337 177h12m-6-6v12m33-162h12m-6-6v12M36 190h12m-6-6v12" />
    </g>
    <use href="#bundle" stroke="url(#ink)" />
    <use href="#bundle" stroke="url(#ink)" transform="translate(520) scale(-1 1)" />
    {[[96,117], [186,44], [314,131], [373,183], [253,206], [412,84], [159,147]].map(([x,y]) =>
      <g key={x} fill="var(--teal)">
        <circle cx={x} cy={y} r="7" opacity=".13"/>
        <circle cx={x} cy={y} r="2.3"/>
      </g>)}
  </svg>
})
