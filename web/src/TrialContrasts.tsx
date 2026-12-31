import { useEffect, useState } from 'react'
import { ChevronDown, RotateCw } from 'lucide-react'
import type { Study } from './evidence'
import { useLang } from './i18n'

type Value = number | null
type Contrast = {
  pmid: string
  doi: string
  day: number
  drug: string
  response_pct: Value
  placebo_response_pct: Value
  ymrs_change: Value
  placebo_ymrs_change: Value
  response_difference_pp: Value
  response_ratio: Value
  ymrs_difference_points: Value
}

function agrees(value: Value, expected: Value, tolerance = 0.000001) {
  if (expected === null) return value === null
  return value !== null && Number.isFinite(value) && Math.abs(value - expected) <= tolerance
}

// Reconcile each displayed estimate with this trial's own arms, even when
// the same drug appears in another trial returned by the endpoint.
function align(rows: Contrast[], study: Study): Contrast[] {
  if (!Array.isArray(rows)) throw new Error()
  const selected = rows.filter(row => row?.pmid === study.pmid)
  const controls = study.arms.filter(a => a.drug.toLowerCase() === 'placebo')
  const active = study.arms.filter(a => a.drug.toLowerCase() !== 'placebo')
  if (controls.length !== 1 || !active.length || selected.length !== active.length) throw new Error()
  const [control] = controls
  return active.map(arm => {
    const row = selected.find(r => r.drug === arm.drug)
    const pct = arm.response_pct
    const base = control.response_pct
    const score = arm.ymrs_change
    const placebo = control.ymrs_change
    if (!row || row.day !== study.day || row.doi !== study.doi
      || row.response_pct !== pct || row.placebo_response_pct !== base
      || row.ymrs_change !== score || row.placebo_ymrs_change !== placebo
      || !agrees(row.response_difference_pp, pct === null || base === null ? null : pct - base)
      || !agrees(row.ymrs_difference_points, score === null || placebo === null ? null : score - placebo)
      || !agrees(row.response_ratio, pct === null || !base ? null : pct / base, 0.000500001)) {
      throw new Error()
    }
    return row
  })
}

function signed(value: Value, missing: string) {
  return value === null ? missing : (value > 0 ? '+' : '') + value.toFixed(1)
}

function Comparisons({study}: {study: Study}) {
  const { lang, t } = useLang()
  const pt = lang === 'pt'
  const [rows, setRows] = useState<Contrast[]>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/statistics', {signal:controller.signal})
      if (!response.ok) throw new Error()
      const report = await response.json()
      const verified = align(report.contrasts, study)
      if (!controller.signal.aborted) setRows(verified)
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [study, attempt])

  if (failed) return <div role="alert">
    {pt ? 'Não foi possível verificar as comparações deste ensaio.' : 'Unable to verify comparisons for this trial.'}
    <button onClick={() => {setFailed(false); setAttempt(a => a + 1)}}><RotateCw size={14} aria-hidden/>{t('retry')}</button>
  </div>
  if (!rows) return <p role="status">{pt ? 'Verificando comparações…' : 'Checking comparisons…'}</p>
  return <>
    <table aria-label={(pt ? 'Comparações com placebo para ' : 'Placebo comparisons for ') + study.label}>
      <thead><tr>
        <th scope="col">{pt ? `Dia ${study.day}` : `Day ${study.day}`}</th>
        {rows.map(row => <th key={row.drug} scope="col">{row.drug}</th>)}
      </tr></thead>
      <tbody>
        <tr><th scope="row">{t('measure_response')} <small>{pt ? 'pontos percentuais' : 'percentage points'}</small></th>
          {rows.map(row => <td key={row.drug}>{signed(row.response_difference_pp, t('no_data'))}</td>)}</tr>
        <tr><th scope="row">{t('measure_ymrs')} <small>{pt ? 'pontos' : 'points'}</small></th>
          {rows.map(row => <td key={row.drug}>{signed(row.ymrs_difference_points, t('no_data'))}</td>)}</tr>
        <tr><th scope="row">{pt ? 'Razão de resposta' : 'Response ratio'}</th>
          {rows.map(row => <td key={row.drug}>{row.response_ratio?.toFixed(3) ?? t('no_data')}</td>)}</tr>
      </tbody>
    </table>
    <p>{pt
      ? 'As diferenças subtraem o placebo de cada braço ativo. Diferenças negativas na YMRS indicam maior queda no escore.'
      : 'Differences subtract placebo from each active arm. Negative YMRS differences indicate a larger drop in score.'}</p>
    <p>{pt
      ? 'A razão divide percentuais de resposta arredondados. Não é um risco relativo calculado a partir de contagens verificadas. Nenhum intervalo foi inferido.'
      : 'The ratio divides rounded response percentages. It is not a risk ratio calculated from verified counts. No intervals were inferred.'}</p>
  </>
}

export function TrialContrasts({study}: {study: Study}) {
  const { t } = useLang()
  const [open, setOpen] = useState(false)
  return <details className="trial-contrasts" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>{t('compare_placebo')}<ChevronDown size={16} aria-hidden/></summary>
    {open && <Comparisons key={study.pmid} study={study}/>}
  </details>
}
