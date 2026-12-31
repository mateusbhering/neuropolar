export type Arm = {
  drug: string
  randomized: number | null
  response_pct: number | null
  ymrs_change: number | null
}

export type Study = {
  pmid: string
  doi: string
  title: string
  label: string
  year: number
  population: string
  day: number
  outcome: string
  notes: string
  arms: Arm[]
}

export type PhaseMetric = 'madrs_change' | 'madrs_lsmd' | 'median_days' | 'hazard_ratio'

export type PhaseArm = {
  label: string
  drug: string
  randomized: number | null
  value: number | null
  ci_low: number | null
  ci_high: number | null
  secondary_pct: number | null
}

export type PhaseContrast = {
  label: string
  drug: string
  value: number | null
  placebo_value: number | null
  difference: number | null
  ci_low: number | null
  ci_high: number | null
  secondary_pct: number | null
  placebo_secondary_pct: number | null
  secondary_difference_pp: number | null
}

export type PhaseStudy = {
  pmid: string
  doi: string
  title: string
  label: string
  year: number
  phase: 'depression' | 'maintenance'
  population: string
  duration: string
  outcome: string
  result: string
  drugs: string[]
  limitations: string
  locator: string
  metric_type: PhaseMetric
  arms: PhaseArm[]
  contrasts: PhaseContrast[]
}

function isArm(value: unknown): value is Arm {
  if (!value || typeof value !== 'object') return false
  const arm = value as Arm
  return typeof arm.drug === 'string' && !!arm.drug.trim()
    && (arm.randomized === null || (Number.isInteger(arm.randomized) && arm.randomized > 0))
    && (arm.response_pct === null || (Number.isFinite(arm.response_pct) && arm.response_pct >= 0 && arm.response_pct <= 100))
    && (arm.ymrs_change === null || Number.isFinite(arm.ymrs_change))
}

function isStudy(value: unknown): value is Study {
  if (!value || typeof value !== 'object') return false
  const study = value as Study
  return typeof study.pmid === 'string' && /^\d+$/.test(study.pmid)
    && typeof study.doi === 'string' && /^10\.\d{4,9}\/\S+$/.test(study.doi)
    && [study.title, study.label, study.population, study.notes, study.outcome].every(text => typeof text === 'string')
    && Number.isInteger(study.day) && study.day > 0 && Number.isInteger(study.year)
    && Array.isArray(study.arms) && study.arms.length > 0 && study.arms.every(isArm)
}

function isFiniteOrNull(v: unknown): v is number | null {
  return v === null || (typeof v === 'number' && Number.isFinite(v))
}

function agrees(actual: number | null, expected: number | null, tol = 0.000001) {
  if (expected === null) return actual === null
  return actual !== null && Math.abs(actual - expected) <= tol
}

function isPhaseArm(value: unknown): value is PhaseArm {
  if (!value || typeof value !== 'object') return false
  const arm = value as PhaseArm
  return typeof arm.label === 'string' && !!arm.label.trim()
    && typeof arm.drug === 'string' && !!arm.drug.trim()
    && (arm.randomized === null || (Number.isInteger(arm.randomized) && arm.randomized > 0))
    && isFiniteOrNull(arm.value) && isFiniteOrNull(arm.ci_low) && isFiniteOrNull(arm.ci_high)
    && (arm.secondary_pct === null || (typeof arm.secondary_pct === 'number' && Number.isFinite(arm.secondary_pct) && arm.secondary_pct >= 0 && arm.secondary_pct <= 100))
}

function isPhaseStudy(value: unknown): value is PhaseStudy {
  if (!value || typeof value !== 'object') return false
  const s = value as PhaseStudy
  if (typeof s.pmid !== 'string' || !/^\d+$/.test(s.pmid)
    || typeof s.doi !== 'string' || !/^10\.\d{4,9}\/\S+$/.test(s.doi)
    || (s.phase !== 'depression' && s.phase !== 'maintenance')
    || (s.phase === 'depression' && s.metric_type !== 'madrs_change' && s.metric_type !== 'madrs_lsmd')
    || (s.phase === 'maintenance' && s.metric_type !== 'median_days' && s.metric_type !== 'hazard_ratio')
    || ![s.title, s.label, s.population, s.duration, s.outcome, s.result, s.limitations, s.locator].every(t => typeof t === 'string' && t.trim())
    || !Number.isInteger(s.year) || !Array.isArray(s.arms) || s.arms.length < 2 || !s.arms.every(isPhaseArm)
    || !Array.isArray(s.contrasts)) return false
  const controls = s.arms.filter(a => a.drug.toLowerCase() === 'placebo')
  const active = s.arms.filter(a => a.drug.toLowerCase() !== 'placebo')
  if (controls.length !== 1 || s.contrasts.length !== active.length) return false
  const [control] = controls
  if (s.metric_type === 'madrs_lsmd' && control.value !== 0) return false
  if (s.metric_type === 'hazard_ratio' && control.value !== 1) return false
  return active.every(arm => {
    const row = s.contrasts.find(c => c.label === arm.label && c.drug === arm.drug)
    if (!row || !isFiniteOrNull(row.value) || !isFiniteOrNull(row.placebo_value)
      || !isFiniteOrNull(row.difference) || !isFiniteOrNull(row.ci_low) || !isFiniteOrNull(row.ci_high)
      || !isFiniteOrNull(row.secondary_pct) || !isFiniteOrNull(row.placebo_secondary_pct)
      || !isFiniteOrNull(row.secondary_difference_pp)) return false
    if (s.metric_type === 'madrs_change') {
      const expDiff = arm.value === null || control.value === null ? null : arm.value - control.value
      return agrees(row.value, arm.value) && agrees(row.placebo_value, control.value)
        && agrees(row.difference, expDiff) && row.ci_low === null && row.ci_high === null
        && row.secondary_pct === null && row.placebo_secondary_pct === null && row.secondary_difference_pp === null
    }
    if (s.metric_type === 'median_days') {
      const expDiff = arm.value === null || control.value === null ? null : arm.value - control.value
      const expSec = arm.secondary_pct === null || control.secondary_pct === null
        ? null : arm.secondary_pct - control.secondary_pct
      return agrees(row.value, arm.value) && agrees(row.placebo_value, control.value)
        && agrees(row.difference, expDiff) && row.ci_low === null && row.ci_high === null
        && agrees(row.secondary_pct, arm.secondary_pct) && agrees(row.placebo_secondary_pct, control.secondary_pct)
        && agrees(row.secondary_difference_pp, expSec)
    }
    if (s.metric_type === 'madrs_lsmd') {
      return agrees(row.value, arm.value) && agrees(row.placebo_value, 0) && agrees(row.difference, arm.value)
        && agrees(row.ci_low, arm.ci_low) && agrees(row.ci_high, arm.ci_high)
        && row.secondary_pct === null && row.placebo_secondary_pct === null && row.secondary_difference_pp === null
    }
    return agrees(row.value, arm.value) && agrees(row.placebo_value, 1) && row.difference === null
      && agrees(row.ci_low, arm.ci_low) && agrees(row.ci_high, arm.ci_high)
      && row.secondary_pct === null && row.placebo_secondary_pct === null && row.secondary_difference_pp === null
  })
}

export async function readEvidence(signal: AbortSignal): Promise<Study[]> {
  const response = await fetch('/api/evidence', { signal })
  if (!response.ok) throw new Error('Unable to load the evidence. Check the API connection and try again.')
  const data = await response.json()
  if (!Array.isArray(data?.studies) || !data.studies.every(isStudy)) {
    throw new Error('The evidence is incomplete or in an unexpected format. Check the API schema.')
  }
  return data.studies
}

export async function readPhases(signal: AbortSignal): Promise<PhaseStudy[]> {
  const response = await fetch('/api/phases', { signal })
  if (!response.ok) throw new Error('Unable to load phase evidence. Check the API connection and try again.')
  const data = await response.json()
  if (!Array.isArray(data?.studies) || !data.studies.every(isPhaseStudy)) {
    throw new Error('The phase evidence is incomplete or in an unexpected format. Check the API schema.')
  }
  return data.studies
}
