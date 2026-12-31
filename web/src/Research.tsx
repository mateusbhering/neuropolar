import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Copy, FileSearch, Search } from 'lucide-react'
import { useLang } from './i18n'
import './research.css'

const prompts = [
  'What response rates did Keck report?',
  'How did MADRS scores change with lurasidone?',
  'What was the time to intervention with lamotrigine?',
]
const topics = {
  response: 'Response', ymrs: 'YMRS change', madrs: 'MADRS change',
  intervention: 'Time to intervention', recurrence: 'Time to recurrence',
}
const phases = {mania:'Acute mania', depression:'Bipolar depression', maintenance:'Maintenance'}
type Phase = keyof typeof phases
type Finding = {
  phase: Phase, topic: keyof typeof topics, pmid: string, doi: string, label: string,
  duration: string, population: string, statement: string, limitation: string,
  excerpt: {start:number, text:string}, results_sha256: string,
}
const messages = {
  clarify: 'These studies cover different treatment phases. Choose a phase and ask again.',
  no_evidence: 'No single supported outcome matches all those terms. Try a study name, drug or outcome. Other research may exist.',
  missing: 'The selected abstract does not give the requested value.',
  out_of_scope: 'This tool cannot recommend a treatment, rank medications or predict an individual response. Ask about a reported trial outcome.',
}
type Answer = {
  status: keyof typeof messages | 'evidence', findings: Finding[], missing_pmids: string[],
}
type Query = { question: string, phase: Phase | 'all' }

const missingNotes: Record<string, [string, string]> = {
  '15669897': ['Bowden et al.', 'does not report numerical day-21 lithium outcomes in the abstract.'],
  '19014751': ['Tohen et al.', 'does not report numerical week-3 divalproex YMRS outcomes in the abstract.'],
}

function verified(data: Answer, phase: Query['phase']) {
  if (!Array.isArray(data?.findings) || !Array.isArray(data.missing_pmids)
    || data.missing_pmids.some(id => !Object.hasOwn(missingNotes, id) || (phase !== 'all' && phase !== 'mania'))) return false
  if (data.status !== 'evidence') {
    return Object.hasOwn(messages, data.status) && data.findings.length === 0
      && (data.status === 'missing') === Boolean(data.missing_pmids.length)
  }
  return data.findings.length > 0 && (!data.missing_pmids.length || data.findings[0]?.phase === 'mania')
    && data.findings.every(f =>
    f && Object.hasOwn(phases, f.phase) && f.phase === data.findings[0].phase
    && (phase === 'all' || f.phase === phase) && Object.hasOwn(topics, f.topic)
    && /^[1-9]\d*$/.test(f.pmid) && /^10\.\d{4,9}\/\S+$/.test(f.doi)
    && /^[0-9a-f]{64}$/.test(f.results_sha256)
    && Number.isInteger(f.excerpt?.start) && f.excerpt.start >= 0
    && [f.label,f.duration,f.population,f.statement,f.limitation,f.excerpt.text]
      .every(t => typeof t === 'string' && t.trim()))
}

function CitedResult({item, browse}: {item: Finding, browse:(pmid:string)=>void}) {
  const [copy, setCopy] = useState<'idle'|'done'|'manual'>('idle')
  const source = 'https://pubmed.ncbi.nlm.nih.gov/' + item.pmid + '/#abstract'
  const citation = [
    item.label, phases[item.phase] + ' · ' + item.duration, item.population,
    item.statement, item.limitation, source, 'https://doi.org/' + item.doi,
    'Research preview. Independent clinical review pending.',
  ].join('\n')
  async function copyFinding() {
    try {
      await navigator.clipboard.writeText(citation)
      setCopy('done')
    } catch { setCopy('manual') }
  }

  return <section className="finding" aria-label={item.label + ' ' + topics[item.topic]}>
    <div>
      <div className="finding-context">{phases[item.phase]} · {item.duration}</div>
      <h3>{topics[item.topic]}</h3>
      <p>{item.population}</p>
      <p className="finding-result">{item.statement}</p>
      <p>{item.limitation}</p>
      <div className="finding-tools">
        <button onClick={copyFinding}><Copy size={15} aria-hidden/>Copy with citation</button>
        <button onClick={() => browse(item.pmid)}>View in library</button>
      </div>
      <div role="status">{copy === 'done' && 'Finding and citation copied.'}
        {copy === 'manual' && <label>Select and copy the finding and citation
          <textarea readOnly rows={5} value={citation} onFocus={e=>e.target.select()}/>
        </label>}
      </div>
    </div>
    <aside>
      <a className="source-link" href={source} target="_blank" rel="noopener noreferrer">
        {item.label} · PMID {item.pmid}<ArrowUpRight size={15} aria-hidden/>
      </a>
      <p>Abstract · Results excerpt</p>
      <blockquote cite={source}>“{item.excerpt.text}”</blockquote>
      <a href={'https://doi.org/' + item.doi} target="_blank" rel="noopener noreferrer">DOI {item.doi}</a>
      <details>
        <summary>Check source location</summary>
        <p>Starts at character {item.excerpt.start + 1} of the whitespace-normalized Results section. Read the Methods and full Results for context.</p>
        <p>Results SHA-256</p><code>{item.results_sha256}</code>
      </details>
    </aside>
  </section>
}

export function Research({browse}: {browse:(pmid:string)=>void}) {
  const { t } = useLang()
  const [question,setQuestion] = useState('')
  const [phase,setPhase] = useState<Query['phase']>('all')
  const [result,setResult] = useState<Answer>()
  const [state,setState] = useState<'idle'|'busy'|'failed'>('idle')
  const current = useRef<AbortController | null>(null)
  useEffect(() => () => current.current?.abort(), [])
  function clear() {
    current.current?.abort()
    setResult(undefined)
    setState('idle')
  }
  async function ask(query: Query) {
    clear()
    const controller = new AbortController()
    current.current = controller
    setState('busy')
    try {
      const response = await fetch('/api/ask', {method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify(query), signal:controller.signal, cache:'no-store'})
      if (!response.ok) throw new Error()
      const data: Answer = await response.json()
      if (!verified(data, query.phase)) throw new Error()
      if (!controller.signal.aborted) {setResult(data); setState('idle')}
    } catch {
      if (!controller.signal.aborted) setState('failed')
    }
  }
  return <div className="research">
    <p>{t('assistant_intro')}</p>
    <form onSubmit={e => { e.preventDefault(); if (state !== 'busy' && question.trim()) ask({phase, question:question.trim()}) }}>
      <label className="library-keywords">
        <FileSearch size={20} aria-hidden/>
        <textarea rows={1} aria-label="Research question" placeholder={t('assistant_placeholder')}
          onKeyDown={e => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (state !== 'busy') e.currentTarget.form?.requestSubmit()
            }
          }}
          value={question} maxLength={250} autoComplete="off" spellCheck={false}
          onChange={e => {clear(); setQuestion(e.target.value)}}/>
      </label>
      <label className="select"><select aria-label="Research phase" value={phase}
        onChange={e => {clear(); setPhase(e.target.value as Query['phase'])}}>
        <option value="all">{t('all_phases')}</option>
        <option value="mania">{t('title_mania')}</option>
        <option value="depression">{t('title_depression')}</option>
        <option value="maintenance">{t('title_maintenance')}</option>
      </select><ChevronDown size={16} aria-hidden/></label>
      <button type="submit" disabled={!question.trim() || state === 'busy'}>{t('assistant_btn')}</button>
    </form>
    <div className="library-help">
      <p>{t('assistant_help')}</p>
      {(question || phase !== 'all') && <button onClick={()=>{clear(); setQuestion(''); setPhase('all')}}>{t('assistant_clear')}</button>}
    </div>
    {state === 'busy' && <p role="status">Checking sources…</p>}
    {state === 'failed' && <p role="alert">Unable to verify sources. Check the local service and ask again.</p>}
    {result && <div>
      <p role="status">{result.status === 'evidence'
        ? result.findings.length + (result.findings.length === 1 ? ' cited finding' : ' cited findings') + ' · Compare groups within each study only.'
        : messages[result.status]}</p>
      {result.missing_pmids.map(id => <p className="finding-gap" key={id}>
        <a href={'https://pubmed.ncbi.nlm.nih.gov/'+id+'/#abstract'} target="_blank" rel="noopener noreferrer">{missingNotes[id][0]} · PMID {id}</a>
        {' '}{missingNotes[id][1]}
      </p>)}
      {result.findings.map(f=><CitedResult key={f.pmid+f.topic} item={f} browse={browse}/>)}
    </div>}
    {state === 'idle' && !result?.findings.length && <div className="research-prompts">
      <h2>{t('assistant_try')}</h2>
      {prompts.map(q=><button key={q} onClick={()=>{setQuestion(q);setPhase('all');ask({question:q,phase:'all'})}}>
        <Search size={16} aria-hidden/>{q}
      </button>)}
    </div>}
  </div>
}
