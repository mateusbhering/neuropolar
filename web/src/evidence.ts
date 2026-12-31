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

export async function readEvidence(signal: AbortSignal): Promise<Study[]> {
  const response = await fetch('/api/evidence', { signal })
  if (!response.ok) throw new Error('Unable to load the evidence. Check the API connection and try again.')
  const data = await response.json()
  if (!Array.isArray(data?.studies) || !data.studies.every(isStudy)) {
    throw new Error('The evidence is incomplete or in an unexpected format. Check the API schema.')
  }
  return data.studies
}
