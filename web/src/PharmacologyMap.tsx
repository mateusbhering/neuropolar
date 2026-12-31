import { useEffect, useState } from 'react'
import { ArrowUpRight, RotateCcw } from 'lucide-react'
import { useLang } from './i18n'

export type DrugName =
  | 'Lithium' | 'Aripiprazole' | 'Quetiapine' | 'Lamotrigine' | 'Lurasidone'
  | 'Divalproex' | 'Olanzapine' | 'Carbamazepine' | 'Cariprazine'

type TargetId = 'd2' | 'ht2a' | 'ht1a' | 'na' | 'gaba' | 'gsk3b' | 'unknown'
type PhaseId = 'mania' | 'depression' | 'maintenance'
type NodeId = `drug:${DrugName}` | `target:${TargetId}` | `phase:${PhaseId}`

type TargetDef = {
  id: TargetId
  label: { en: string; pt: string }
  note: { en: string; pt: string }
  kind: 'label' | 'preclinical'
}

type PhaseDef = {
  id: PhaseId
  label: { en: string; pt: string }
  note: { en: string; pt: string }
}

const DRUGS: DrugName[] = [
  'Lithium', 'Aripiprazole', 'Quetiapine', 'Lamotrigine', 'Lurasidone',
  'Divalproex', 'Olanzapine', 'Carbamazepine', 'Cariprazine',
]

const TARGETS: TargetDef[] = [
  {
    id: 'd2',
    label: { en: 'Dopamine (D₂ / unspec.)', pt: 'Dopamina (D₂ / não espec.)' },
    note: {
      en: 'FDA §12.1 proposes D₂ partial agonism (aripiprazole, cariprazine) or D₂ antagonism (quetiapine, lurasidone), and dopamine antagonism in schizophrenia without specifying subtype (olanzapine). Clinical causality in bipolar disorder remains unestablished.',
      pt: 'A FDA §12.1 propõe agonismo parcial D₂ (aripiprazol, cariprazina) ou antagonismo D₂ (quetiapina, lurasidona), e antagonismo dopaminérgico na esquizofrenia sem especificar subtipo (olanzapina). Causalidade clínica no transtorno bipolar não estabelecida.',
    },
    kind: 'label',
  },
  {
    id: 'ht2a',
    label: { en: 'Serotonin 5-HT₂ / 5-HT₂A', pt: 'Serotonina 5-HT₂ / 5-HT₂A' },
    note: {
      en: 'Proposed receptor antagonism in FDA §12.1 labels across five atypical antipsychotics (for olanzapine, specifically noted as a hypothesis for schizophrenia).',
      pt: 'Antagonismo receptor proposto nas bulas FDA §12.1 para os cinco antipsicóticos atípicos (para olanzapina, citado especificamente como hipótese na esquizofrenia).',
    },
    kind: 'label',
  },
  {
    id: 'ht1a',
    label: { en: 'Serotonin 5-HT₁A', pt: 'Serotonina 5-HT₁A' },
    note: {
      en: 'Proposed partial agonism in FDA §12.1 labels for aripiprazole and cariprazine.',
      pt: 'Agonismo parcial proposto nas bulas FDA §12.1 para aripiprazol e cariprazina.',
    },
    kind: 'label',
  },
  {
    id: 'na',
    label: { en: 'Voltage-gated Na⁺', pt: 'Canais de Na⁺' },
    note: {
      en: 'Laboratory inhibition of voltage-sensitive sodium channels may modulate glutamate release; role in bipolar maintenance is unresolved (DailyMed §12.1).',
      pt: 'Inibição laboratorial de canais de sódio dependentes de voltagem pode modular glutamato; papel na manutenção bipolar segue não resolvido (DailyMed §12.1).',
    },
    kind: 'preclinical',
  },
  {
    id: 'gaba',
    label: { en: 'GABA pathway', pt: 'Via GABA' },
    note: {
      en: 'Suggested in epilepsy (increased brain GABA); therapeutic mechanism of valproate in bipolar mania is not established (DailyMed §12.1).',
      pt: 'Sugerida em epilepsia (aumento de GABA cerebral); mecanismo terapêutico do valproato na mania bipolar não estabelecido (DailyMed §12.1).',
    },
    kind: 'preclinical',
  },
  {
    id: 'gsk3b',
    label: { en: 'GSK-3β / iPSC firing', pt: 'GSK-3β / neurônios iPSC' },
    note: {
      en: 'Preclinical enzyme inhibition (Klein & Melton 1996) and cultured donor neuron excitability (Mertens et al. 2015). Cannot predict individual human response.',
      pt: 'Inibição enzimática pré-clínica (Klein & Melton 1996) e excitabilidade em neurônios iPSC (Mertens et al. 2015). Não prediz resposta clínica individual.',
    },
    kind: 'preclinical',
  },
  {
    id: 'unknown',
    label: { en: 'Unestablished in bipolar', pt: 'Não estabelecido' },
    note: {
      en: 'US prescribing labels explicitly state the therapeutic mechanism in bipolar indications is unknown or unclear (lithium, carbamazepine, divalproex, olanzapine).',
      pt: 'As bulas da FDA declaram explicitamente que o mecanismo terapêutico nas indicações bipolares é desconhecido ou incerto (lítio, carbamazepina, divalproato, olanzapina).',
    },
    kind: 'label',
  },
]

const PHASES: PhaseDef[] = [
  {
    id: 'mania',
    label: { en: 'Acute mania', pt: 'Mania aguda' },
    note: {
      en: '6 day-21 randomized trials in NeuroPolar (Keck 2009, Bowden 2005, Tohen 2008, Bowden 2006, Weisler 2004, Sachs 2015).',
      pt: '6 ensaios randomizados de 21 dias no NeuroPolar (Keck 2009, Bowden 2005, Tohen 2008, Bowden 2006, Weisler 2004, Sachs 2015).',
    },
  },
  {
    id: 'depression',
    label: { en: 'Bipolar depression', pt: 'Depressão bipolar' },
    note: {
      en: '3 MADRS randomized trials in NeuroPolar (Young 2010 EMBOLDEN I, Loebel 2014, Durgam 2016).',
      pt: '3 ensaios randomizados com MADRS no NeuroPolar (Young 2010 EMBOLDEN I, Loebel 2014, Durgam 2016).',
    },
  },
  {
    id: 'maintenance',
    label: { en: 'Maintenance', pt: 'Manutenção' },
    note: {
      en: '3 relapse/intervention prevention trials in NeuroPolar (Calabrese 2003, Weisler 2011 Trial 144, Tohen 2006).',
      pt: '3 ensaios de prevenção de recaída/intervenção no NeuroPolar (Calabrese 2003, Weisler 2011 Trial 144, Tohen 2006).',
    },
  },
]

const DRUG_TARGET_EDGES: Array<[DrugName, TargetId, 'label' | 'preclinical']> = [
  ['Lithium', 'gsk3b', 'preclinical'],
  ['Lithium', 'unknown', 'label'],
  ['Aripiprazole', 'd2', 'label'],
  ['Aripiprazole', 'ht2a', 'label'],
  ['Aripiprazole', 'ht1a', 'label'],
  ['Quetiapine', 'd2', 'label'],
  ['Quetiapine', 'ht2a', 'label'],
  ['Lamotrigine', 'na', 'preclinical'],
  ['Lurasidone', 'd2', 'label'],
  ['Lurasidone', 'ht2a', 'label'],
  ['Divalproex', 'gaba', 'preclinical'],
  ['Divalproex', 'unknown', 'label'],
  ['Olanzapine', 'd2', 'label'],
  ['Olanzapine', 'ht2a', 'label'],
  ['Olanzapine', 'unknown', 'label'],
  ['Carbamazepine', 'unknown', 'label'],
  ['Cariprazine', 'd2', 'label'],
  ['Cariprazine', 'ht2a', 'label'],
  ['Cariprazine', 'ht1a', 'label'],
]

const DRUG_PHASE_EDGES: Array<[DrugName, PhaseId]> = [
  ['Lithium', 'mania'],
  ['Lithium', 'depression'],
  ['Lithium', 'maintenance'],
  ['Aripiprazole', 'mania'],
  ['Quetiapine', 'mania'],
  ['Quetiapine', 'depression'],
  ['Quetiapine', 'maintenance'],
  ['Lamotrigine', 'maintenance'],
  ['Lurasidone', 'depression'],
  ['Divalproex', 'mania'],
  ['Olanzapine', 'mania'],
  ['Olanzapine', 'maintenance'],
  ['Carbamazepine', 'mania'],
  ['Cariprazine', 'mania'],
  ['Cariprazine', 'depression'],
]

const DRUG_TO_TARGETS = new Map<DrugName, Set<TargetId>>()
const DRUG_TO_PHASES = new Map<DrugName, Set<PhaseId>>()
for (const [d, t] of DRUG_TARGET_EDGES) {
  if (!DRUG_TO_TARGETS.has(d)) DRUG_TO_TARGETS.set(d, new Set())
  DRUG_TO_TARGETS.get(d)!.add(t)
}
for (const [d, p] of DRUG_PHASE_EDGES) {
  if (!DRUG_TO_PHASES.has(d)) DRUG_TO_PHASES.set(d, new Set())
  DRUG_TO_PHASES.get(d)!.add(p)
}

export function PharmacologyMap({
  selectedDrug,
  onSelectDrug,
}: {
  selectedDrug: DrugName
  onSelectDrug: (drug: DrugName) => void
}) {
  const { lang, t } = useLang()
  const [focus, setFocus] = useState<NodeId | null>(null)
  useEffect(() => setFocus(null), [selectedDrug])
  const active: NodeId = focus ?? `drug:${selectedDrug}`

  const highlightedDrugs = new Set<DrugName>()
  const highlightedTargets = new Set<TargetId>()
  const highlightedPhases = new Set<PhaseId>()

  if (active.startsWith('drug:')) {
    const d = active.slice(5) as DrugName
    highlightedDrugs.add(d)
    DRUG_TO_TARGETS.get(d)?.forEach(id => highlightedTargets.add(id))
    DRUG_TO_PHASES.get(d)?.forEach(id => highlightedPhases.add(id))
  } else if (active.startsWith('target:')) {
    const tid = active.slice(7) as TargetId
    highlightedTargets.add(tid)
    for (const [d, tg] of DRUG_TARGET_EDGES) {
      if (tg === tid) highlightedDrugs.add(d)
    }
  } else if (active.startsWith('phase:')) {
    const pid = active.slice(6) as PhaseId
    highlightedPhases.add(pid)
    for (const [d, ph] of DRUG_PHASE_EDGES) {
      if (ph === pid) highlightedDrugs.add(d)
    }
  }

  // Topology: Targets (left) ← Drugs (center) → Clinical Phases (right).
  // No direct Target→Phase edges exist, preventing false transitive clinical claims.
  const targetY = (i: number) => 76 + i * 52
  const drugY = (i: number) => 56 + i * 42
  const phaseY = (i: number) => 126 + i * 102

  const targetPos = Object.fromEntries(TARGETS.map((tg, i) => [tg.id, { x: 116, y: targetY(i) }])) as Record<TargetId, { x: number; y: number }>
  const drugPos = Object.fromEntries(DRUGS.map((d, i) => [d, { x: 460, y: drugY(i) }])) as Record<DrugName, { x: number; y: number }>
  const phasePos = Object.fromEntries(PHASES.map((ph, i) => [ph.id, { x: 804, y: phaseY(i) }])) as Record<PhaseId, { x: number; y: number }>

  const curve = (x1: number, y1: number, x2: number, y2: number) => {
    const mx = (x1 + x2) / 2
    return `M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`
  }

  const activeTarget = active.startsWith('target:') ? TARGETS.find(x => x.id === active.slice(7)) : null
  const activePhase = active.startsWith('phase:') ? PHASES.find(x => x.id === active.slice(6)) : null

  return <section className="pharm-map" aria-label={t('mech_map_title')}>
    <div className="pharm-map-head">
      <div>
        <h2>{t('mech_map_title')}</h2>
        <p>{t('mech_map_sub')}</p>
      </div>
      {focus && <button className="map-reset" onClick={() => setFocus(null)}>
        <RotateCcw size={14} aria-hidden />{t('mech_reset_map')}
      </button>}
    </div>

    <div className="pharm-legend" aria-label={lang === 'pt' ? 'Níveis de evidência' : 'Evidence tiers'}>
      <span><i className="leg label" />{t('mech_legend_label')}</span>
      <span><i className="leg preclinical" />{t('mech_legend_preclinical')}</span>
      <span><i className="leg trial" />{t('mech_legend_trial')}</span>
    </div>

    <div className="pharm-svg-wrap">
      <svg viewBox="0 0 920 432" role="img" aria-label={t('mech_map_title')}>
        <text x="116" y="24" className="col-title" textAnchor="middle">{t('mech_col_targets')}</text>
        <text x="460" y="24" className="col-title" textAnchor="middle">{t('mech_col_drugs')}</text>
        <text x="804" y="24" className="col-title" textAnchor="middle">{t('mech_col_phases')}</text>

        {/* Left edges: Target ← Drug (hypotheses & preclinical findings only) */}
        {DRUG_TARGET_EDGES.map(([drug, tid, kind]) => {
          const on = !active.startsWith('phase:') && highlightedDrugs.has(drug) && highlightedTargets.has(tid)
          const p1 = targetPos[tid]
          const p2 = drugPos[drug]
          return <path key={`td-${tid}-${drug}`}
            d={curve(p1.x + 104, p1.y, p2.x - 77, p2.y)}
            className={`map-edge ${kind} ${on ? 'active' : 'dim'}`} />
        })}

        {/* Right edges: Drug → Clinical Phase (human RCTs in NeuroPolar only) */}
        {DRUG_PHASE_EDGES.map(([drug, pid]) => {
          const on = !active.startsWith('target:') && highlightedDrugs.has(drug) && highlightedPhases.has(pid)
          const p1 = drugPos[drug]
          const p2 = phasePos[pid]
          return <path key={`dp-${drug}-${pid}`}
            d={curve(p1.x + 77, p1.y, p2.x - 76, p2.y)}
            className={`map-edge trial ${on ? 'active' : 'dim'}`} />
        })}

        {/* Column 1 (Left): Targets */}
        {TARGETS.map(tg => {
          const pos = targetPos[tg.id]
          const on = highlightedTargets.has(tg.id)
          const isCurrent = active === `target:${tg.id}`
          return <g key={tg.id} className={`map-node target ${tg.kind} ${on ? 'on' : 'off'} ${isCurrent ? 'selected' : ''}`}
            tabIndex={0} role="button" aria-pressed={isCurrent} aria-label={`Map target: ${tg.label[lang]}`}
            onClick={() => setFocus(prev => prev === `target:${tg.id}` ? null : `target:${tg.id}`)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFocus(prev => prev === `target:${tg.id}` ? null : `target:${tg.id}`) } }}>
            <rect x={pos.x - 104} y={pos.y - 18} width="208" height="36" rx="8" />
            <text x={pos.x} y={pos.y + 4} textAnchor="middle">{tg.label[lang]}</text>
          </g>
        })}

        {/* Column 2 (Center): Medications */}
        {DRUGS.map(drug => {
          const pos = drugPos[drug]
          const on = highlightedDrugs.has(drug)
          const isCurrent = active === `drug:${drug}`
          return <g key={drug} className={`map-node ${on ? 'on' : 'off'} ${isCurrent ? 'selected' : ''}`}
            tabIndex={0} role="button" aria-pressed={isCurrent} aria-label={`Map drug: ${drug}`}
            onClick={() => { setFocus(null); onSelectDrug(drug) }}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFocus(null); onSelectDrug(drug) } }}>
            <rect x={pos.x - 77} y={pos.y - 16} width="154" height="32" rx="8" />
            <text x={pos.x} y={pos.y + 4} textAnchor="middle">{drug}</text>
          </g>
        })}

        {/* Column 3 (Right): Clinical Phases */}
        {PHASES.map(ph => {
          const pos = phasePos[ph.id]
          const on = highlightedPhases.has(ph.id)
          const isCurrent = active === `phase:${ph.id}`
          return <g key={ph.id} className={`map-node phase ${on ? 'on' : 'off'} ${isCurrent ? 'selected' : ''}`}
            tabIndex={0} role="button" aria-pressed={isCurrent} aria-label={`Map phase: ${ph.label[lang]}`}
            onClick={() => setFocus(prev => prev === `phase:${ph.id}` ? null : `phase:${ph.id}`)}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFocus(prev => prev === `phase:${ph.id}` ? null : `phase:${ph.id}`) } }}>
            <rect x={pos.x - 76} y={pos.y - 22} width="152" height="44" rx="10" />
            <text x={pos.x} y={pos.y + 4} textAnchor="middle">{ph.label[lang]}</text>
          </g>
        })}
      </svg>
    </div>

    {(activeTarget || activePhase) && <div className="map-inspector" aria-live="polite">
      <strong>{activeTarget ? activeTarget.label[lang] : activePhase!.label[lang]}</strong>
      <p>{activeTarget ? activeTarget.note[lang] : activePhase!.note[lang]}</p>
      <div className="map-chips">
        {[...highlightedDrugs].map(d => <button key={d} onClick={() => { setFocus(null); onSelectDrug(d) }}>
          {d}<ArrowUpRight size={13} aria-hidden />
        </button>)}
      </div>
    </div>}
  </section>
}
