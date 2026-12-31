import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, Copy, RotateCw, Search } from 'lucide-react'
import { RegistryNote, RegistryProvider } from './Registry'
import { Research } from './Research'
import { useLang } from './i18n'
import safety from './safety.json'
import './library.css'

const phases = { mania: 'Acute mania', depression: 'Bipolar depression', maintenance: 'Maintenance' }
type Phase = keyof typeof phases
type Filters = { query: string, phase: 'all' | Phase }
type Publication = {
  pmid: string
  doi: string
  title: string
  label: string
  year: number
  phase: Phase
  population: string
  duration: string
  outcome: string
  result: string
  drugs: string[]
  limitations: string
  locator: string
}
type Results = {
  items: Publication[]
  total: number
  status: 'browse' | 'matched' | 'no_match' | 'out_of_scope'
}

function validResults(data: Results, phase: Filters['phase']) {
  if (!Array.isArray(data?.items) || data.items.length !== data.total
    || !['browse', 'matched', 'no_match', 'out_of_scope'].includes(data.status)) return false
  if (['no_match', 'out_of_scope'].includes(data.status)) return data.total === 0
  return data.items.every(row => {
    if (!row || !Object.hasOwn(phases, row.phase) || (phase !== 'all' && row.phase !== phase)) return false
    const fields = [row.pmid, row.doi, row.label, row.title, row.population, row.duration,
      row.outcome, row.result, row.limitations, row.locator]
    return fields.every(field => typeof field === 'string' && field.trim())
      && /^[1-9]\d*$/.test(row.pmid) && /^10\.\d{4,9}\/\S+$/.test(row.doi)
      && Number.isInteger(row.year) && Array.isArray(row.drugs) && row.drugs.length > 0
      && row.drugs.every(drug => typeof drug === 'string' && drug.trim())
  }) && new Set(data.items.map(row => row.pmid)).size === data.total
}

function SafetyNote({row}: {row: Publication}) {
  const { lang } = useLang()
  const pt = lang === 'pt'
  const report = safety[row.pmid as keyof typeof safety]
  if (!report || report.doi.toLowerCase() !== row.doi.toLowerCase()) return null
  const trial144 = row.pmid === '22054050'
  return <>
    <dt>{pt ? 'Achados de segurança selecionados' : 'Selected safety findings'}</dt>
    <dd>{report.note}
      <div className="safety-links">
        {trial144 ? <>
          <a href="https://www.psychiatrist.com/PublishingImages/v72n1103.pdf#page=8"
            target="_blank" rel="noopener noreferrer">{pt ? 'Texto de segurança, p. 1459' : 'Safety text, p. 1459'}</a>
          <a href="https://www.psychiatrist.com/PublishingImages/v72n1103.pdf#page=9"
            target="_blank" rel="noopener noreferrer">{pt ? 'Tabela 7, p. 1460' : 'Table 7, p. 1460'}</a>
          <a href="https://www.psychiatrist.com/PublishingImages/v75n0319.pdf#page=1"
            target="_blank" rel="noopener noreferrer">{pt ? 'Correção de 2014' : '2014 correction'}</a>
        </> : <a href={'https://pubmed.ncbi.nlm.nih.gov/' + row.pmid + '/#abstract'}
          target="_blank" rel="noopener noreferrer">{pt ? 'Resumo · Resultados' : 'Abstract · Results'}</a>}
      </div>
    </dd>
  </>
}

function RecordDetails({ row }: { row: Publication }) {
  const { lang, t } = useLang()
  const pt = lang === 'pt'
  const [copy, setCopy] = useState<'ready' | 'done' | 'manual'>('ready')
  const citation = row.label + ' (' + row.year + '). ' + row.title +
    (/[.?!]$/.test(row.title) ? ' ' : '. ') + 'https://doi.org/' + row.doi + ' (PMID ' + row.pmid + ')'

  async function copyCitation() {
    try {
      await navigator.clipboard.writeText(citation)
      setCopy('done')
    } catch {
      setCopy('manual')
    }
  }

  return <details className="publication" onToggle={event => {
    if (!event.currentTarget.open) setCopy('ready')
  }}>
    <summary>
      <span className="study-meta">{row.label} ({row.year})</span>
      <span className="study-description">
        <strong>{row.drugs.join(' · ')}</strong>
        <span>{row.title}</span>
      </span>
      <ChevronDown aria-hidden size={18}/>
    </summary>
    <div className="study-reading">
      <dl>
        <dt>{t('population')}</dt><dd>{row.population}</dd>
        <dt>{t('duration')}</dt><dd>{row.duration}</dd>
        <dt>{pt ? 'Desfecho' : 'Outcome'}</dt><dd>{row.outcome}</dd>
        <dt>{t('reported_result')}</dt><dd>{row.result}</dd>
        <SafetyNote row={row}/>
        <dt>{pt ? 'Limitações' : 'Limitations'}</dt><dd>{row.limitations}</dd>
        <RegistryNote pmid={row.pmid}/>
        <dt>{t('source_location')}</dt><dd>{row.locator}</dd>
      </dl>
      <div className="study-actions">
        <a className="source-link" href={'https://pubmed.ncbi.nlm.nih.gov/' + row.pmid + '/'}
          target="_blank" rel="noopener noreferrer">PubMed · {row.pmid}<ArrowUpRight size={15} aria-hidden/></a>
        <a className="source-link" href={'https://doi.org/' + row.doi}
          target="_blank" rel="noopener noreferrer">{pt ? 'Artigo via DOI' : 'Article via DOI'}<ArrowUpRight size={15} aria-hidden/></a>
        <button onClick={copyCitation}><Copy aria-hidden size={15}/>{pt ? 'Copiar citação' : 'Copy citation'}</button>
      </div>
      <div role="status">
        {copy === 'done' && (pt ? 'Citação copiada.' : 'Citation copied.')}
        {copy === 'manual' && <label>{pt ? 'Área de transferência indisponível. Selecione a citação para copiar manualmente.' : 'Clipboard unavailable. Select the citation to copy manually.'}
          <textarea readOnly value={citation} onFocus={e => e.target.select()} rows={4}/>
        </label>}
      </div>
    </div>
  </details>
}

function PublicationList({ results, reset }: {
  results: Results, reset: () => void
}) {
  const { lang, t } = useLang()
  const pt = lang === 'pt'
  if (!results.total) {
    const restricted = results.status === 'out_of_scope'
    return <div className="empty" role="status">
      <h2>{restricted
        ? (pt ? 'Fora do escopo desta biblioteca' : 'Outside the scope of this library')
        : (pt ? 'Nenhum estudo correspondente' : 'No matching studies')}</h2>
      <p>{restricted
        ? (pt ? 'Busque por um fármaco ou desfecho para explorar estudos publicados. Esta ferramenta não orienta tratamento pessoal.' : 'Search for a drug or outcome to explore published research. This tool cannot advise on personal treatment.')
        : (pt ? 'Tente outra palavra-chave ou fase. A ausência aqui não descarta outras evidências publicadas.' : 'Try another keyword or phase. A missing result here does not rule out other published evidence.')}</p>
      <button onClick={reset}>{pt ? 'Ver todos os estudos' : 'Browse all studies'}</button>
    </div>
  }

  return <>
    <p role="status" className="result-count">
      {pt
        ? `${results.total} ${results.total === 1 ? 'estudo' : 'estudos'}${results.status === 'matched' ? (results.total === 1 ? ' encontrado' : ' encontrados') : ''}. Selecione um título para ver resultados, limitações e citação.`
        : `${results.total} ${results.total === 1 ? 'study' : 'studies'}${results.status === 'matched' ? ' found' : ''}. Select a title for results, limitations and citation.`}
    </p>
    {Object.entries(phases).map(([phase]) => {
      const papers = results.items.filter(row => row.phase === phase)
      const label = t(phaseKeyMap[phase as Phase])
      return papers.length > 0 && <section className="library-group" data-phase={phase} key={phase} aria-label={label}>
        <h2>{label}</h2>
        <div>{papers.map(row => <RecordDetails key={row.pmid} row={row}/>)}</div>
      </section>
    })}
  </>
}

const defaults: Filters = { query: '', phase: 'all' }

const phaseKeyMap = { mania: 'title_mania', depression: 'title_depression', maintenance: 'title_maintenance' } as const
export function Library() {
  const { lang, t } = useLang()
  const [assistant, setAssistant] = useState(false)
  const [input, setInput] = useState('')
  const [filters, setFilters] = useState(defaults)
  const [results, setResults] = useState<Results>()
  const [error, setError] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    async function search() {
      const response = await fetch('/api/search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(filters), signal: controller.signal,
      })
      if (!response.ok) throw new Error()
      const data: Results = await response.json()
      if (!validResults(data, filters.phase)) throw new Error()
      if (!controller.signal.aborted) setResults(data)
    }
    search().catch(() => {
      if (!controller.signal.aborted) setError(true)
    })
    return () => controller.abort()
  }, [filters])

  function submit(next: Filters) {
    setError(false)
    setResults(undefined)
    setFilters({ ...next })
  }

  function reset() {
    setInput('')
    submit(defaults)
  }

  return <section className="library">
    <div className="library-title">
      <h1 className="lab-title">{t('library_title')}</h1>
      <div className="switch" role="group" aria-label="Evidence tools">
        <button aria-pressed={!assistant} onClick={()=>setAssistant(false)}>{t('tab_studies')}</button>
        <button aria-pressed={assistant} onClick={()=>setAssistant(true)}>{t('tab_assistant')}</button>
      </div>
    </div>
    {assistant ? <Research browse={pmid=>{
      setInput(pmid)
      submit({query:pmid, phase:'all'})
      setAssistant(false)
    }}/> : <>
    <p>{t('library_intro')}</p>
    <form role="search" aria-label="Evidence library" onSubmit={event => {
      event.preventDefault()
      submit({ ...filters, query: input.trim() })
    }}>
      <label className="library-keywords">
        <Search size={20} aria-hidden/>
        <input type="search" aria-label="Keywords" placeholder={t('search_placeholder')}
          value={input} maxLength={250} autoComplete="off" onChange={event => setInput(event.target.value)}/>
      </label>
      <label className="select">
        <select aria-label="Treatment phase" value={filters.phase} onChange={event =>
          submit({ query: input.trim(), phase: event.target.value as Filters['phase'] })}>
          <option value="all">{t('all_phases')}</option>
          {(Object.keys(phases) as Phase[]).map(phase => <option key={phase} value={phase}>{t(phaseKeyMap[phase])}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden/>
      </label>
      <button type="submit">{t('search_btn')}</button>
    </form>
    <div className="library-help">
      <p>{t('library_help')}</p>
      {(filters.phase !== 'all' || filters.query || input) && <button onClick={reset}>{t('clear_filters')}</button>}
    </div>
    <RegistryProvider>
    {error ? <div className="empty" role="alert">
      <p>{lang === 'pt' ? 'Não foi possível verificar os resultados da biblioteca. Verifique o serviço local e tente novamente.' : 'Unable to verify the library results. Check the local service and retry.'}</p>
      <button onClick={() => submit(filters)}><RotateCw size={16} aria-hidden/>{t('retry')}</button>
    </div> : results
      ? <PublicationList results={results} reset={reset}/>
      : <p role="status">{lang === 'pt' ? 'Buscando na biblioteca…' : 'Searching the library…'}</p>}
    </RegistryProvider>
    </>}
  </section>
}
