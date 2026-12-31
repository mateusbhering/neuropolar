import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLang } from './i18n'

type Link = {
  relationship: 'direct' | 'indirect' | 'unresolved'
  accession: string | null
  reference_type: string | null
  nct: string | null
}
type Trial = {
  nct: string
  protocol: string
  enrollment: number | null
  enrollment_type: 'ACTUAL' | 'ESTIMATED' | null
  has_results: boolean
  primary_groups: Record<string, {analyzed:number}> | null
}
type Snapshot = { publications: Record<string, Link>, registrations: Record<string, Trial> }

// Publication totals remain separate from registration and analysis counts.
// See docs/science/registry.md for source locations and the indirect match.
const reviewed: Record<string, [string, number, string, string]> = {
  '17107240': ['NCT00060905', 377, 'randomized', 'randomizados'],
  '18835043': ['NCT00095511', 480, 'randomized', 'randomizados'],
  '19014751': ['NCT00094549', 521, 'randomized', 'randomizados'],
  '20122369': ['NCT00206141', 802, 'randomized', 'randomizados'],
  '22054050': ['NCT00314184', 1226, 'randomized', 'randomizados'],
  '24170180': ['NCT00868699', 505, 'randomized', 'randomizados'],
  '26541814': ['NCT01396447', 571, 'in the intent-to-treat population', 'na população intenção de tratar'],
}
const Registry = createContext<Snapshot | null | undefined>(undefined)

export function RegistryProvider({children}: {children: ReactNode}) {
  const [data, setData] = useState<Snapshot | null>()
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/registry', {signal:controller.signal})
      if (!response.ok) throw new Error()
      const snapshot = await response.json()
      if (!controller.signal.aborted) setData(snapshot ?? null)
    }
    load().catch(() => { if (!controller.signal.aborted) setData(null) })
    return () => controller.abort()
  }, [])
  return <Registry.Provider value={data}>{children}</Registry.Provider>
}

function Details({pmid}: {pmid:string}) {
  const { lang } = useLang()
  const pt = lang === 'pt'
  const data = useContext(Registry)
  if (data === undefined) return <>{pt ? 'Verificando snapshot local do registro…' : 'Checking the local registry snapshot…'}</>
  const link = data?.publications?.[pmid]
  const unavailable = <>{pt
    ? 'Verificação do registro indisponível. Os resultados do artigo permanecem separados.'
    : 'Registry verification unavailable. Article results remain separate.'}</>
  if (!link) return unavailable
  if (link.relationship === 'unresolved' && !reviewed[pmid]
    && link.nct === null && link.accession === null && link.reference_type === null) {
    return <>{pt
      ? 'Nenhum NCT confirmado pela referência do PubMed ou busca no registro. Situação de registro permanece desconhecida.'
      : 'No NCT confirmed from the PubMed accession or registry reference search. Registration remains unknown.'}</>
  }
  if (!link.nct || reviewed[pmid]?.[0] !== link.nct) return unavailable
  const trial = data?.registrations?.[link.nct]
  const indirect = link.relationship === 'indirect' && pmid === '18835043'
    && link.reference_type === 'BACKGROUND' && link.accession === null
  const direct = link.relationship === 'direct' && link.accession === link.nct
    && (link.reference_type === 'RESULT' || link.reference_type === 'DERIVED')
  if ((!indirect && !direct) || trial?.nct !== link.nct || typeof trial.protocol !== 'string'
    || typeof trial.has_results !== 'boolean'
    || (trial.enrollment !== null && !Number.isSafeInteger(trial.enrollment))) return unavailable
  const [, reportedCount, countLabelEn, countLabelPt] = reviewed[pmid]
  const url = 'https://clinicaltrials.gov/study/' + link.nct
  const groups = trial.primary_groups && Object.values(trial.primary_groups)
  const expectedGroups: Record<string, number> = { NCT00868699: 3, NCT01396447: 4 }
  const analyzed = trial.has_results && groups?.length === expectedGroups[link.nct]
    && groups.every(g => Number.isSafeInteger(g?.analyzed) && g.analyzed > 0)
    ? groups.reduce((sum,g) => sum + g.analyzed, 0) : null
  const enrollType = trial.enrollment_type === 'ACTUAL'
    ? (pt ? 'efetivo' : 'actual')
    : trial.enrollment_type === 'ESTIMATED'
      ? (pt ? 'estimado' : 'estimated')
      : (pt ? 'tipo não especificado' : 'type unspecified')
  return <div className="registry-note">
    <strong>{indirect ? (pt ? 'Vínculo indireto' : 'Indirect link') : (pt ? 'Correspondência direta de identificador' : 'Direct identifier match')}</strong>
    <div className="safety-links">
      <a href={url} target="_blank" rel="noopener noreferrer">{link.nct} · {trial.protocol}</a>
      {indirect && <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC2812439/pdf/#page=4"
        target="_blank" rel="noopener noreferrer">{pt ? 'Referência cruzada · Tabela 1' : 'Cross-reference · Table 1'}</a>}
      {trial.has_results && <a href={url + '?tab=results'} target="_blank" rel="noopener noreferrer">{pt ? 'Resultados publicados' : 'Posted results'}</a>}
    </div>
    <p>{indirect
      ? (pt
        ? 'Uma revisão associa este ensaio ao artigo. O registro cita o artigo como contexto (BACKGROUND). O PubMed não fornece código NCT.'
        : 'A review associates this trial with the article. The registry cites it as background. PubMed supplies no NCT accession.')
      : (pt
        ? `O código no PubMed corresponde a este registro. O ClinicalTrials.gov classifica a referência como ${link.reference_type}.`
        : 'The PubMed accession matches this registry record. The registry labels the reference ' + link.reference_type + '.')}</p>
    <p>{pt
      ? `Inscrição no registro · ${trial.enrollment ?? 'desconhecida'} (${enrollType}). O artigo relata ${reportedCount} ${countLabelPt}.`
      : `Registry enrollment · ${trial.enrollment ?? 'unknown'} (${enrollType}). The article reports ${reportedCount} ${countLabelEn}.`}
      {trial.enrollment !== null && trial.enrollment !== reportedCount && (pt ? ' A diferença permanece em aberto.' : ' The difference remains unresolved.')}
      {analyzed !== null && (pt ? ` A análise principal incluiu ${analyzed} participantes.` : ' The primary analysis included ' + analyzed + ' participants.')}</p>
    {!trial.has_results && <p>{pt ? 'Sem resultados publicados neste snapshot do registro.' : 'No posted results in this registry snapshot.'}</p>}
  </div>
}

export function RegistryNote({pmid}: {pmid:string}) {
  const { lang } = useLang()
  return <><dt>{lang === 'pt' ? 'Registro do ensaio' : 'Trial registration'}</dt><dd><Details pmid={pmid}/></dd></>
}
