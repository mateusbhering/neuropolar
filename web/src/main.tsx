import { useState, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, ChevronDown, CircleAlert, Moon, RotateCw, Sun } from 'lucide-react'
import '@fontsource-variable/manrope/index.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import './styles.css'
import { TrialContrasts } from './TrialContrasts'
import { PhaseExplorer } from './PhaseExplorer'
import { Library } from './Library'
import { Lab } from './Lab'
import { Mechanisms } from './Mechanisms'
import { Fibers } from './Fibers'
import { readEvidence, type Study } from './evidence'

function SourceLink({ study }: { study: Study }) {
  return <a className="source-link" href={`https://pubmed.ncbi.nlm.nih.gov/${study.pmid}/`}
    target="_blank" rel="noopener noreferrer">
    PubMed · {study.pmid}<ArrowUpRight aria-hidden size={16}/>
  </a>
}

function ResponseChart({ study, drug }: { study: Study, drug: string }) {
  const hasResponse = study.arms.some(a => a.response_pct !== null)
  const hasYmrs = study.arms.some(a => a.ymrs_change !== null)
  const [change, setChange] = useState(!hasResponse && hasYmrs)
  useEffect(() => {
    if (!hasResponse && hasYmrs) setChange(true)
    else if (hasResponse && !hasYmrs) setChange(false)
  }, [study.pmid, hasResponse, hasYmrs])
  const metric = change ? 'ymrs_change' : 'response_pct'
  const values = study.arms.map(arm => arm[metric] ?? 0)
  // Keep zero visible and preserve signs. Use a fixed scale for percentages.
  const low = change ? Math.floor(Math.min(0, ...values) / 5) * 5 : 0
  const high = change ? Math.max(low === 0 ? 5 : 0, Math.ceil(Math.max(...values) / 5) * 5) : 100
  const position = (v: number) => 100 * (v - low) / (high - low)
  const ticks = Array.from({ length: 5 }, (_, i) => low + i * (high - low) / 4)
  return <section className="chart" aria-label="Outcomes">
    <div className="chart-head">
      <h2>Day {study.day} outcomes</h2>
      <div className="switch" role="group" aria-label="Measure">
        <button aria-pressed={!change} onClick={() => setChange(false)}>Response</button>
        <button aria-pressed={change} onClick={() => setChange(true)}>YMRS change</button>
      </div>
    </div>
    <figure>
      <figcaption>{change ? 'Mean change in Young Mania Rating Scale score from baseline' : 'Participants meeting the trial’s response criterion'}</figcaption>
      {study.arms.every(a => a[metric] === null)
        ? <p className="blank">No values for this measure in the extracted abstract data.</p>
        : <table className="bars">
          <thead><tr>
            <th scope="col"><span className="sr">Trial arm</span></th>
            <th scope="col" className="scale">
              <span className="sr">Plot</span>
              {ticks.map(v => <span key={v} style={{left: position(v) + '%'}} aria-hidden>{v}{!change && '%'}</span>)}
            </th>
            <th scope="col"><span className="sr">{change ? 'Change in points' : 'Response rate'}</span></th>
          </tr></thead>
          <tbody>{study.arms.map(arm => {
            const value = arm[metric]
            return <tr key={arm.drug} className={arm.drug === drug ? 'focused' : ''}>
              <th scope="row">{arm.drug}<small>{arm.randomized === null ? 'n unavailable' : 'n = ' + arm.randomized}</small></th>
              <td className="track" aria-hidden>
                {ticks.map(v => <i key={v} style={{left: position(v) + '%'}} />)}
                {value !== null && <div className={arm.drug.toLowerCase() === 'placebo' ? 'bar placebo' : 'bar'}
                  style={{left: position(Math.min(value, 0)) + '%', width: Math.abs(position(value) - position(0)) + '%'}} />}
              </td>
              <td className="number">{value === null ? <span className="missing">No data</span>
                : change ? value : value + '%'}</td>
            </tr>
          })}</tbody>
        </table>}
    </figure>
    <TrialContrasts study={study}/>
    <div className="caption">
      <p>n is the number randomized to each arm. The number analyzed may differ.</p>
      <p>Abstract estimates only. Confidence intervals are unavailable here. Missing values are never treated as zero.</p>
    </div>
  </section>
}

function Explorer({ studies }: { studies: Study[] }) {
  const [drug, setDrug] = useState('')
  const [pmid, setPmid] = useState(studies[0].pmid)
  const drugs = [...new Set(studies.flatMap(row => row.arms.map(arm => arm.drug)))].sort()
  const matches = studies.filter(study => !drug || study.arms.some(arm => arm.drug === drug))
  const selected = matches.find(study => study.pmid === pmid) ?? matches[0]
  return <>
    <div className="filters">
      <label className="select">
        <select aria-label="Drug in trial" value={drug} onChange={e => setDrug(e.target.value)}>
          <option value="">All drugs</option>
          {drugs.map(name => <option key={name}>{name}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden />
      </label>
      <div className="trials" role="group" aria-label="Select trial">
        {matches.map(row => <button key={row.pmid} aria-pressed={selected.pmid === row.pmid}
          onClick={() => setPmid(row.pmid)}>{row.label} ({row.year})</button>)}
      </div>
    </div>
    <div className="paper" aria-live="polite">
      <ResponseChart study={selected} drug={drug}/>
      <aside>
        <div className="source-head"><h2>Trial record</h2><SourceLink study={selected}/></div>
        <h3>{selected.title}</h3>
        <dl>
          <dt>Population</dt><dd>{selected.population}</dd>
          <dt>Primary outcome</dt><dd>{selected.outcome}</dd>
          {selected.notes && <><dt>Interpretation</dt><dd>{selected.notes}</dd></>}
        </dl>
      </aside>
    </div>
  </>
}

function Sources({ studies, browse }: {studies: Study[], browse: () => void}) {
  return <section className="sources">
    <h2>Source abstracts</h2>
    <p className="other-phases">These records supply the acute mania charts. <button onClick={browse}>Browse sources for all phases</button></p>
    {studies.map(study => <article key={study.pmid}>
      <div><span>{study.label} ({study.year})</span><h3>{study.title}</h3></div>
      <SourceLink study={study} />
    </article>)}
  </section>
}

function Methods() {
  return <section className="methods">
    <h2>Reading the evidence</h2>
    <h3>Scope and selection</h3>
    <p>The trial explorer covers selected acute mania trials. The evidence library also covers bipolar depression and maintenance. Neither view is a systematic review. In the explorer, choose a drug to find trials that include it. The chart retains every arm of the selected trial to preserve its context.</p>
    <h3>Distinct outcomes</h3>
    <p>Response is a percentage based on the trial’s criterion. The mean change in Young Mania Rating Scale (YMRS) score uses points. A negative change means the reported score fell from baseline.</p>
    <h3>Limits on interpretation</h3>
    <p>Compare groups within a single trial. Different trials can enroll different populations and use different analyses. The chart displays reported values without pooling, ranking treatments or reconstructing individual results.</p>
    <p>Check the linked abstracts for methods and limitations. Independent clinical review is pending. This tool does not provide treatment recommendations.</p>
  </section>
}

const sections = ['Trial explorer', 'Evidence', 'Mechanisms', 'Sources', 'Methods', 'Lab'] as const
type ExplorerPhase = 'mania' | 'depression' | 'maintenance'

const phaseCovers: Record<ExplorerPhase, [string, string, string]> = {
  mania: ['Bipolar I disorder', 'Acute mania', 'Explore 3-week treatment outcomes in acute mania trials.'],
  depression: ['Bipolar depression', 'Bipolar depression', 'Explore MADRS depression score changes in acute bipolar depression trials.'],
  maintenance: ['Long-term prevention', 'Maintenance', 'Explore time to mood episode intervention or relapse in maintenance trials.'],
}

const phaseLabels: Record<ExplorerPhase, string> = {
  mania: 'Acute mania',
  depression: 'Bipolar depression',
  maintenance: 'Maintenance',
}

const covers = {
  'Trial explorer': ['Acute mania', 'Explore treatment outcomes in acute mania trials.'],
  Mechanisms: ['Mechanisms', 'Explore pharmacology, neurobiology and the limits of each study.'],
  Sources: ['Explorer sources', 'Check the publications behind the acute mania charts.'],
  Methods: ['Methods', 'Understand how to interpret the reported outcomes.'],
}

function App() {
  const [section, setSection] = useState<typeof sections[number]>(sections[0])
  const [explorerPhase, setExplorerPhase] = useState<ExplorerPhase>('mania')
  const [light, setLight] = useState(() => localStorage.getItem('np-theme') === 'light')
  const [attempt, setAttempt] = useState(0)
  const [studies, setStudies] = useState<Study[]>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    readEvidence(controller.signal).then(setStudies).catch(e => {
      if (!controller.signal.aborted) setError(e.message || 'Unable to load the evidence.')
    })
    return () => controller.abort()
  }, [attempt])
  useEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    localStorage.setItem('np-theme', light ? 'light' : 'dark')
  }, [light])

  return <>
    <header>
      <div className="page top">
        <div className="brand"><img src="/mark.svg" alt="" width="37" height="37"/>NeuroPolar</div>
        <nav aria-label="Workspace">
          {sections.map(name => <button key={name} aria-current={section === name ? 'page' : undefined}
            onClick={() => setSection(name)}>{name}</button>)}
        </nav>
        <button className="theme" aria-label={light ? 'Use dark mode' : 'Use light mode'} onClick={() => setLight(!light)}>
          {light ? <Moon size={19}/> : <Sun size={19}/>}
        </button>
      </div>
    </header>
    <main className="page">
      {section === 'Evidence' ? <Library/> : section === 'Lab' ? <><h1 className="lab-title">Data &amp; model lab</h1><Lab/></> : <>
      <div className="cover">
        <div>
          <p className="kicker">{section === 'Trial explorer' ? phaseCovers[explorerPhase][0] : 'Bipolar disorder'}</p>
          <h1>{section === 'Trial explorer' ? phaseCovers[explorerPhase][1] : covers[section][0]}</h1>
          <p className="intro">{section === 'Trial explorer' ? phaseCovers[explorerPhase][2] : covers[section][1]}</p>
        </div>
        <Fibers/>
      </div>
      <div className="notice"><CircleAlert size={16} aria-hidden/>Research preview. Independent clinical review is pending.</div>
      </>}
      {section === 'Methods' && <Methods/>}
      {section === 'Mechanisms' && <Mechanisms/>}
      {section === 'Trial explorer' && <div className="phase-bar">
        <div className="switch" role="group" aria-label="Treatment phase">
          {(Object.keys(phaseLabels) as ExplorerPhase[]).map(p => <button key={p}
            aria-pressed={explorerPhase === p} onClick={() => setExplorerPhase(p)}>
            {phaseLabels[p]}
          </button>)}
        </div>
        <span className="phase-hint">Each phase uses its own clinical scale and time window.</span>
      </div>}
      {section === 'Trial explorer' && explorerPhase !== 'mania' && <PhaseExplorer key={explorerPhase} phase={explorerPhase}/>}
      <div hidden={(section !== 'Trial explorer' || explorerPhase !== 'mania') && section !== 'Sources'}>
      {error || studies?.length === 0
        ? <section role="alert" className="empty">
          <p>{error || 'No trials are available. Check the evidence dataset and reload.'}</p>
          <button onClick={() => {setError(''); setStudies(undefined); setAttempt(attempt + 1)}}><RotateCw size={15} />Retry</button>
        </section>
        : !studies ? <p role="status">Loading trial records…</p> : <>
          {section === 'Trial explorer' && explorerPhase === 'mania' && <Explorer studies={studies}/>}
          {section === 'Sources' && <Sources studies={studies} browse={() => setSection('Evidence')}/>}
        </>}
      </div>
    </main>
    <footer className="page">For research only. No treatment recommendations.</footer>
  </>
}

createRoot(document.getElementById('root')!).render(<App/>)
