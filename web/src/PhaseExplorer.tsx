import { useEffect, useState } from 'react'
import { ArrowUpRight, ChevronDown, RotateCw } from 'lucide-react'
import { readPhases, type PhaseStudy } from './evidence'

function signed(value: number | null, digits = 1) {
  if (value === null) return 'No data'
  return (value > 0 ? '+' : '') + value.toFixed(digits)
}

function PhaseContrasts({ study }: { study: PhaseStudy }) {
  const [open, setOpen] = useState(false)
  const hasSecondary = study.contrasts.some(c => c.secondary_difference_pp !== null)
  return <details className="trial-contrasts" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Compare with placebo<ChevronDown size={16} aria-hidden/></summary>
    {open && <>
      <table aria-label={'Placebo comparisons for ' + study.label}>
        <thead><tr>
          <th scope="col">{study.duration}</th>
          {study.contrasts.map(c => <th key={c.label} scope="col">{c.label}</th>)}
        </tr></thead>
        <tbody>
          {study.metric_type === 'madrs_change' && <tr>
            <th scope="row">MADRS difference <small>points vs placebo</small></th>
            {study.contrasts.map(c => <td key={c.label}>{signed(c.difference)}</td>)}
          </tr>}
          {study.metric_type === 'madrs_lsmd' && <>
            <tr>
              <th scope="row">MADRS LSMD <small>points vs placebo</small></th>
              {study.contrasts.map(c => <td key={c.label}>{signed(c.difference)}</td>)}
            </tr>
            <tr>
              <th scope="row">95% CI <small>published</small></th>
              {study.contrasts.map(c => <td key={c.label}>
                {c.ci_low !== null && c.ci_high !== null ? `${c.ci_low.toFixed(1)} to ${c.ci_high.toFixed(1)}` : 'No data'}
              </td>)}
            </tr>
          </>}
          {study.metric_type === 'median_days' && <>
            <tr>
              <th scope="row">Median time difference <small>days vs placebo</small></th>
              {study.contrasts.map(c => <td key={c.label}>{signed(c.difference, 0)}</td>)}
            </tr>
            {hasSecondary && <tr>
              <th scope="row">Relapse rate difference <small>percentage points</small></th>
              {study.contrasts.map(c => <td key={c.label}>{signed(c.secondary_difference_pp)}</td>)}
            </tr>}
          </>}
          {study.metric_type === 'hazard_ratio' && <>
            <tr>
              <th scope="row">Hazard ratio <small>vs placebo</small></th>
              {study.contrasts.map(c => <td key={c.label}>{c.value !== null ? c.value.toFixed(2) : 'No data'}</td>)}
            </tr>
            <tr>
              <th scope="row">95% CI <small>published</small></th>
              {study.contrasts.map(c => <td key={c.label}>
                {c.ci_low !== null && c.ci_high !== null ? `${c.ci_low.toFixed(2)}–${c.ci_high.toFixed(2)}` : 'No data'}
              </td>)}
            </tr>
          </>}
        </tbody>
      </table>
      {study.metric_type === 'madrs_change' && <p>Differences subtract placebo from each active arm. Negative values indicate a larger reduction in MADRS score. No confidence intervals were inferred.</p>}
      {study.metric_type === 'madrs_lsmd' && <p>Values are published least-squares mean differences versus placebo with 95% confidence intervals. Missing arm values are never treated as zero.</p>}
      {study.metric_type === 'median_days' && <p>Positive day differences indicate a longer median time before intervention or relapse compared with placebo. Do not convert medians into recurrence percentages.</p>}
      {study.metric_type === 'hazard_ratio' && <p>A hazard ratio below 1.0 indicates a lower rate of mood-event recurrence versus switching to placebo. Hazard ratios do not give absolute probabilities at a fixed date.</p>}
    </>}
  </details>
}

function PhaseChart({ study, drug }: { study: PhaseStudy, drug: string }) {
  const hasRelapseRate = study.metric_type === 'median_days' && study.arms.some(a => a.secondary_pct !== null)
  const [showRelapse, setShowRelapse] = useState(false)
  useEffect(() => setShowRelapse(false), [study.pmid])

  const mode = hasRelapseRate && showRelapse ? 'relapse_pct' : study.metric_type
  const values = study.arms.flatMap(a => {
    if (mode === 'relapse_pct') return a.secondary_pct === null ? [] : [a.secondary_pct]
    return [a.value, a.ci_low, a.ci_high].filter((v): v is number => v !== null)
  })

  let low = 0
  let high = 100
  let anchor = 0
  let ticks: number[] = []
  let heading = ''
  let subtitle = ''

  if (mode === 'madrs_change') {
    low = Math.floor(Math.min(0, ...values) / 5) * 5
    high = Math.max(0, Math.ceil(Math.max(0, ...values) / 5) * 5)
    anchor = 0
    ticks = Array.from({ length: 5 }, (_, i) => low + i * (high - low) / 4)
    heading = `${study.duration} MADRS change`
    subtitle = 'Mean change from baseline in Montgomery–Åsberg Depression Rating Scale (MADRS) score. More negative values indicate a larger reduction.'
  } else if (mode === 'madrs_lsmd') {
    low = Math.floor(Math.min(-2, ...values) / 2) * 2
    high = Math.max(0, Math.ceil(Math.max(0, ...values) / 2) * 2)
    anchor = 0
    ticks = Array.from({ length: 5 }, (_, i) => low + i * (high - low) / 4)
    heading = 'Week 6 MADRS difference vs placebo'
    subtitle = 'Published least-squares mean difference versus placebo (95% CI). Bars show active-minus-placebo points; placebo is the zero reference.'
  } else if (mode === 'median_days') {
    low = 0
    high = Math.max(100, Math.ceil(Math.max(...values) / 50) * 50)
    anchor = 0
    ticks = Array.from({ length: 5 }, (_, i) => low + i * (high - low) / 4)
    heading = 'Median time to mood event'
    subtitle = 'Published median days from randomization to intervention or symptomatic relapse. Longer bars indicate a longer event-free median.'
  } else if (mode === 'relapse_pct') {
    low = 0
    high = 100
    anchor = 0
    ticks = [0, 25, 50, 75, 100]
    heading = 'Overall relapse rate'
    subtitle = 'Published proportion of participants experiencing symptomatic relapse during double-blind maintenance. Lower percentages indicate fewer relapses.'
  } else {
    low = 0
    high = 1.2
    anchor = 0
    ticks = [0, 0.3, 0.6, 0.9, 1.2]
    heading = 'Hazard ratio vs placebo'
    subtitle = 'Published hazard ratio (95% CI) for recurrence of any mood event versus switching to placebo (reference line = 1.00). Values below 1.00 favor active continuation.'
  }

  const position = (v: number) => 100 * (v - low) / (high - low)

  function formatTick(v: number) {
    if (mode === 'relapse_pct') return `${v}%`
    if (mode === 'hazard_ratio') return v.toFixed(1)
    if (mode === 'median_days') return `${Math.round(v)}d`
    return Number.isInteger(v) ? String(v) : v.toFixed(1)
  }

  function formatValue(arm: PhaseStudy['arms'][number]) {
    if (mode === 'relapse_pct') return arm.secondary_pct === null ? null : `${arm.secondary_pct.toFixed(1)}%`
    if (arm.value === null) return null
    if (mode === 'median_days') return `${Math.round(arm.value)} d`
    if (mode === 'hazard_ratio') {
      if (arm.drug.toLowerCase() === 'placebo') return '1.00 (ref)'
      return arm.ci_low !== null && arm.ci_high !== null
        ? `${arm.value.toFixed(2)} (${arm.ci_low.toFixed(2)}–${arm.ci_high.toFixed(2)})`
        : arm.value.toFixed(2)
    }
    if (mode === 'madrs_lsmd') {
      if (arm.drug.toLowerCase() === 'placebo') return '0.0 (ref)'
      return arm.ci_low !== null && arm.ci_high !== null
        ? `${arm.value.toFixed(1)} (${arm.ci_low.toFixed(1)}, ${arm.ci_high.toFixed(1)})`
        : arm.value.toFixed(1)
    }
    return arm.value.toFixed(1)
  }

  return <section className="chart" aria-label="Outcomes">
    <div className="chart-head">
      <h2>{heading}</h2>
      {hasRelapseRate && <div className="switch" role="group" aria-label="Measure">
        <button aria-pressed={!showRelapse} onClick={() => setShowRelapse(false)}>Median days</button>
        <button aria-pressed={showRelapse} onClick={() => setShowRelapse(true)}>Relapse rate</button>
      </div>}
    </div>
    <figure>
      <figcaption>{subtitle}</figcaption>
      <table className="bars">
        <thead><tr>
          <th scope="col"><span className="sr">Trial arm</span></th>
          <th scope="col" className="scale">
            <span className="sr">Plot</span>
            {ticks.map(v => <span key={v} style={{ left: position(v) + '%' }} aria-hidden>{formatTick(v)}</span>)}
          </th>
          <th scope="col"><span className="sr">Estimate</span></th>
        </tr></thead>
        <tbody>{study.arms.map(arm => {
          const rawVal = mode === 'relapse_pct' ? arm.secondary_pct : arm.value
          const isPlacebo = arm.drug.toLowerCase() === 'placebo'
          const display = formatValue(arm)
          return <tr key={arm.label} className={arm.drug === drug ? 'focused' : ''}>
            <th scope="row">{arm.label}<small>{arm.randomized === null ? 'n unavailable' : 'n = ' + arm.randomized}</small></th>
            <td className="track" aria-hidden>
              {ticks.map(v => <i key={v} style={{ left: position(v) + '%' }} />)}
              {mode === 'hazard_ratio' && <i className="ref-line" style={{ left: position(1.0) + '%' }} />}
              {rawVal !== null && !(isPlacebo && mode === 'madrs_lsmd') && <div
                className={isPlacebo ? 'bar placebo' : 'bar'}
                style={{
                  left: position(Math.min(rawVal, anchor)) + '%',
                  width: Math.max(0.8, Math.abs(position(rawVal) - position(anchor))) + '%',
                }} />}
              {mode !== 'relapse_pct' && arm.ci_low !== null && arm.ci_high !== null && <div
                className="ci-whisker"
                style={{
                  left: position(Math.min(arm.ci_low, arm.ci_high)) + '%',
                  width: Math.abs(position(arm.ci_high) - position(arm.ci_low)) + '%',
                }} />}
            </td>
            <td className="number">{display === null ? <span className="missing">No data</span> : display}</td>
          </tr>
        })}</tbody>
      </table>
    </figure>
    <PhaseContrasts study={study} />
    <div className="caption">
      <p>n is the group size reported in the abstract. Analyzed counts may differ.</p>
      <p>Compare arms within one study only. Scales, durations and stabilization designs differ across studies.</p>
    </div>
  </section>
}

export function PhaseExplorer({ phase }: { phase: 'depression' | 'maintenance' }) {
  const [studies, setStudies] = useState<PhaseStudy[]>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [drug, setDrug] = useState('')
  const [pmid, setPmid] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    readPhases(controller.signal).then(setStudies).catch(e => {
      if (!controller.signal.aborted) setError(e.message || 'Unable to load phase evidence.')
    })
    return () => controller.abort()
  }, [attempt])

  useEffect(() => {
    setDrug('')
    setPmid('')
  }, [phase])

  if (error) {
    return <section role="alert" className="empty">
      <p>{error}</p>
      <button onClick={() => { setError(''); setStudies(undefined); setAttempt(a => a + 1) }}>
        <RotateCw size={15} />Retry
      </button>
    </section>
  }
  if (!studies) return <p role="status">Loading {phase} records…</p>

  const phaseStudies = studies.filter(s => s.phase === phase)
  if (!phaseStudies.length) {
    return <section role="alert" className="empty">
      <p>No {phase} trials are available.</p>
    </section>
  }

  const drugs = [...new Set(phaseStudies.flatMap(s => s.arms.map(a => a.drug)))].sort()
  const activeDrug = drugs.includes(drug) ? drug : ''
  const matches = phaseStudies.filter(s => !activeDrug || s.arms.some(a => a.drug === activeDrug))
  const selected = matches.find(s => s.pmid === pmid) ?? matches[0]

  return <>
    <div className="filters">
      <label className="select">
        <select aria-label="Drug in trial" value={activeDrug} onChange={e => setDrug(e.target.value)}>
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
      <PhaseChart study={selected} drug={activeDrug} />
      <aside>
        <div className="source-head">
          <h2>Trial record</h2>
          <a className="source-link" href={`https://pubmed.ncbi.nlm.nih.gov/${selected.pmid}/`}
            target="_blank" rel="noopener noreferrer">
            PubMed · {selected.pmid}<ArrowUpRight aria-hidden size={16}/>
          </a>
        </div>
        <h3>{selected.title}</h3>
        <dl>
          <dt>Population</dt><dd>{selected.population}</dd>
          <dt>Duration</dt><dd>{selected.duration}</dd>
          <dt>Primary outcome</dt><dd>{selected.outcome}</dd>
          <dt>Reported result</dt><dd>{selected.result}</dd>
          <dt>Interpretation</dt><dd>{selected.limitations}</dd>
          <dt>Source location</dt><dd>{selected.locator}</dd>
        </dl>
      </aside>
    </div>
  </>
}
