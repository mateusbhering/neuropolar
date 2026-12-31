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
import { LangProvider, useLang, type MessageKey } from './i18n'
import { readEvidence, type Study } from './evidence'

function SourceLink({ study }: { study: Study }) {
  return <a className="source-link" href={`https://pubmed.ncbi.nlm.nih.gov/${study.pmid}/`}
    target="_blank" rel="noopener noreferrer">
    PubMed · {study.pmid}<ArrowUpRight aria-hidden size={16}/>
  </a>
}

function ResponseChart({ study, drug }: { study: Study, drug: string }) {
  const { t } = useLang()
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
      <h2>{t('day_outcomes')}</h2>
      <div className="switch" role="group" aria-label="Measure">
        <button aria-pressed={!change} onClick={() => setChange(false)}>{t('measure_response')}</button>
        <button aria-pressed={change} onClick={() => setChange(true)}>{t('measure_ymrs')}</button>
      </div>
    </div>
    <figure>
      <figcaption>{change ? t('caption_ymrs') : t('caption_response')}</figcaption>
      {study.arms.every(a => a[metric] === null)
        ? <p className="blank">{t('no_values_measure')}</p>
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
              <th scope="row">{arm.drug}<small>{arm.randomized === null ? t('n_unavailable') : 'n = ' + arm.randomized}</small></th>
              <td className="track" aria-hidden>
                {ticks.map(v => <i key={v} style={{left: position(v) + '%'}} />)}
                {value !== null && <div className={arm.drug.toLowerCase() === 'placebo' ? 'bar placebo' : 'bar'}
                  style={{left: position(Math.min(value, 0)) + '%', width: Math.abs(position(value) - position(0)) + '%'}} />}
              </td>
              <td className="number">{value === null ? <span className="missing">{t('no_data')}</span>
                : change ? value : value + '%'}</td>
            </tr>
          })}</tbody>
        </table>}
    </figure>
    <TrialContrasts study={study}/>
    <div className="caption">
      <p>{t('mania_cap_1')}</p>
      <p>{t('mania_cap_2')}</p>
    </div>
  </section>
}

function Explorer({ studies }: { studies: Study[] }) {
  const { t } = useLang()
  const [drug, setDrug] = useState('')
  const [pmid, setPmid] = useState(studies[0].pmid)
  const drugs = [...new Set(studies.flatMap(row => row.arms.map(arm => arm.drug)))].sort()
  const matches = studies.filter(study => !drug || study.arms.some(arm => arm.drug === drug))
  const selected = matches.find(study => study.pmid === pmid) ?? matches[0]
  return <>
    <div className="filters">
      <label className="select">
        <select aria-label={t('drug_in_trial')} value={drug} onChange={e => setDrug(e.target.value)}>
          <option value="">{t('all_drugs')}</option>
          {drugs.map(name => <option key={name}>{name}</option>)}
        </select>
        <ChevronDown size={16} aria-hidden />
      </label>
      <div className="trials" role="group" aria-label={t('select_trial')}>
        {matches.map(row => <button key={row.pmid} aria-pressed={selected.pmid === row.pmid}
          onClick={() => setPmid(row.pmid)}>{row.label} ({row.year})</button>)}
      </div>
    </div>
    <div className="paper" aria-live="polite">
      <ResponseChart study={selected} drug={drug}/>
      <aside>
        <div className="source-head"><h2>{t('trial_record')}</h2><SourceLink study={selected}/></div>
        <h3>{selected.title}</h3>
        <dl>
          <dt>{t('population')}</dt><dd>{selected.population}</dd>
          <dt>{t('primary_outcome')}</dt><dd>{selected.outcome}</dd>
          {selected.notes && <><dt>{t('interpretation')}</dt><dd>{selected.notes}</dd></>}
        </dl>
      </aside>
    </div>
  </>
}

function Sources({ studies, browse }: {studies: Study[], browse: () => void}) {
  const { t } = useLang()
  return <section className="sources">
    <h2>{t('sources_heading')}</h2>
    <p className="other-phases">{t('sources_intro')} <button onClick={browse}>{t('browse_all_phases')}</button></p>
    {studies.map(study => <article key={study.pmid}>
      <div><span>{study.label} ({study.year})</span><h3>{study.title}</h3></div>
      <SourceLink study={study} />
    </article>)}
  </section>
}

function Methods() {
  const { t } = useLang()
  return <section className="methods">
    <h2>{t('methods_h2')}</h2>
    <h3>{t('methods_scope_h')}</h3>
    <p>{t('methods_scope_p')}</p>
    <h3>{t('methods_outcomes_h')}</h3>
    <p>{t('methods_outcomes_p')}</p>
    <h3>{t('methods_limits_h')}</h3>
    <p>{t('methods_limits_p1')}</p>
    <p>{t('methods_limits_p2')}</p>
  </section>
}

const sections = ['Trial explorer', 'Evidence', 'Mechanisms', 'Sources', 'Methods', 'Lab'] as const
type Section = typeof sections[number]
type ExplorerPhase = 'mania' | 'depression' | 'maintenance'

const sectionKeys: Record<Section, MessageKey> = {
  'Trial explorer': 'nav_explorer',
  Evidence: 'nav_evidence',
  Mechanisms: 'nav_mechanisms',
  Sources: 'nav_sources',
  Methods: 'nav_methods',
  Lab: 'nav_lab',
}

const phaseCoverKeys: Record<ExplorerPhase, [MessageKey, MessageKey, MessageKey]> = {
  mania: ['kicker_mania', 'title_mania', 'intro_mania'],
  depression: ['kicker_depression', 'title_depression', 'intro_depression'],
  maintenance: ['kicker_maintenance', 'title_maintenance', 'intro_maintenance'],
}

const phaseLabelKeys: Record<ExplorerPhase, MessageKey> = {
  mania: 'title_mania',
  depression: 'title_depression',
  maintenance: 'title_maintenance',
}

const sectionCoverKeys: Record<'Mechanisms' | 'Sources' | 'Methods', [MessageKey, MessageKey]> = {
  Mechanisms: ['title_mechanisms', 'intro_mechanisms'],
  Sources: ['title_sources', 'intro_sources'],
  Methods: ['title_methods', 'intro_methods'],
}

function App() {
  const { lang, setLang, t } = useLang()
  const [section, setSection] = useState<Section>('Trial explorer')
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
            onClick={() => setSection(name)}>{t(sectionKeys[name])}</button>)}
        </nav>
        <div className="controls-right">
          <div className="lang-toggle" role="group" aria-label={t('lang_label')}>
            <button aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
            <button aria-pressed={lang === 'pt'} onClick={() => setLang('pt')}>PT-BR</button>
          </div>
          <button className="theme" aria-label={light ? t('theme_to_dark') : t('theme_to_light')} onClick={() => setLight(!light)}>
            {light ? <Moon size={19}/> : <Sun size={19}/>}
          </button>
        </div>
      </div>
    </header>
    <main className="page">
      {section === 'Evidence' ? <Library/> : section === 'Lab' ? <><h1 className="lab-title">{t('title_lab')}</h1><Lab/></> : <>
      <div className="cover">
        <div>
          <p className="kicker">{section === 'Trial explorer' ? t(phaseCoverKeys[explorerPhase][0]) : t('kicker_disorder')}</p>
          <h1>{section === 'Trial explorer' ? t(phaseCoverKeys[explorerPhase][1]) : t(sectionCoverKeys[section][0])}</h1>
          <p className="intro">{section === 'Trial explorer' ? t(phaseCoverKeys[explorerPhase][2]) : t(sectionCoverKeys[section][1])}</p>
        </div>
        <Fibers/>
      </div>
      <div className="notice"><CircleAlert size={16} aria-hidden/>{t('notice')}</div>
      </>}
      {section === 'Methods' && <Methods/>}
      {section === 'Mechanisms' && <Mechanisms/>}
      {section === 'Trial explorer' && <div className="phase-bar">
        <div className="switch" role="group" aria-label="Treatment phase">
          {(Object.keys(phaseLabelKeys) as ExplorerPhase[]).map(p => <button key={p}
            aria-pressed={explorerPhase === p} onClick={() => setExplorerPhase(p)}>
            {t(phaseLabelKeys[p])}
          </button>)}
        </div>
        <span className="phase-hint">{t('phase_hint')}</span>
      </div>}
      {section === 'Trial explorer' && explorerPhase !== 'mania' && <PhaseExplorer key={explorerPhase} phase={explorerPhase}/>}
      <div hidden={(section !== 'Trial explorer' || explorerPhase !== 'mania') && section !== 'Sources'}>
      {error || studies?.length === 0
        ? <section role="alert" className="empty">
          <p>{error || 'No trials are available. Check the evidence dataset and reload.'}</p>
          <button onClick={() => {setError(''); setStudies(undefined); setAttempt(attempt + 1)}}><RotateCw size={15} />{t('retry')}</button>
        </section>
        : !studies ? <p role="status">{t('loading_trials')}</p> : <>
          {section === 'Trial explorer' && explorerPhase === 'mania' && <Explorer studies={studies}/>}
          {section === 'Sources' && <Sources studies={studies} browse={() => setSection('Evidence')}/>}
        </>}
      </div>
    </main>
    <footer className="page">{t('footer')}</footer>
  </>
}

createRoot(document.getElementById('root')!).render(<LangProvider><App/></LangProvider>)
