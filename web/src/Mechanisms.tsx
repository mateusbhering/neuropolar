import { useState } from 'react'
import { ArrowUpRight, FlaskConical, Microscope, UsersRound } from 'lucide-react'
import { PharmacologyMap, type DrugName } from './PharmacologyMap'
import { useLang, type Lang } from './i18n'

// Keep the labels and study identifiers aligned with docs/science/references.md.
const sources = {
  calabrese: ['Calabrese et al. (2003)', 'https://pubmed.ncbi.nlm.nih.gov/14628976/'],
  loebel: ['Loebel et al. (2014)', 'https://pubmed.ncbi.nlm.nih.gov/24170180/'],
  lamotrigine: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d7e3572d-56fe-4727-2bb4-013ccca22678'],
  lurasidone: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=afad3051-9df2-4c54-9684-e8262a133af8'],
  bowden: ['Bowden et al. (2005)', 'https://pubmed.ncbi.nlm.nih.gov/15669897/'],
  bowden2006: ['Bowden et al. (2006)', 'https://pubmed.ncbi.nlm.nih.gov/17107240/'],
  keck: ['Keck et al. (2009)', 'https://pubmed.ncbi.nlm.nih.gov/18835043/'],
  tohen2008: ['Tohen et al. (2008)', 'https://pubmed.ncbi.nlm.nih.gov/19014751/'],
  weisler2004: ['Weisler et al. (2004)', 'https://pubmed.ncbi.nlm.nih.gov/15119909/'],
  durgam2016: ['Durgam et al. (2016)', 'https://pubmed.ncbi.nlm.nih.gov/26541814/'],
  lithium: ['DailyMed §§8.6, 12.1–12.3', 'https://www.dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=266b92c5-867a-d024-e063-6394a90a3875&type=display'],
  aripiprazole: ['DailyMed §§12.1–12.3', 'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=a280fe6a-18c7-48d1-bbfb-b6d7c7b58cf3'],
  quetiapine: ['DailyMed §§7.1, 12.1–12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=da5c118f-404c-4453-aa10-a8656b1d7501'],
  divalproex: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=0dc024ce-efc8-4690-7cb5-639c728fccac'],
  olanzapine: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=b418946a-1ab4-4d89-a012-d94fc361a3c4'],
  carbamazepine: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=be478f3c-40f6-47cc-8ab9-f420a9372b1c'],
  cariprazine: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=4b5f7c65-aa2d-452a-b3db-bc85c06ff12f'],
  klein: ['Klein & Melton (1996)', 'https://pubmed.ncbi.nlm.nih.gov/8710892/'],
  mertens: ['Mertens et al. (2015)', 'https://pubmed.ncbi.nlm.nih.gov/26524527/'],
} as const

type Citation = keyof typeof sources
type Localized = Record<Lang, string>

function Cite({ source }: {source: Citation}) {
  const [label, url] = sources[source]
  return <a className="source-link" href={url} target="_blank" rel="noopener noreferrer">
    {label}<ArrowUpRight size={15} aria-hidden/>
  </a>
}

const drugs: readonly DrugName[] = [
  'Lithium', 'Aripiprazole', 'Quetiapine', 'Lamotrigine', 'Lurasidone',
  'Divalproex', 'Olanzapine', 'Carbamazepine', 'Cariprazine',
]

type Molecule = {
  file: string
  cid: number
  compound: Localized
  formula: string
  mw: string
}

type Profile = {
  question: Localized
  label: Citation
  trial: Citation
  action: Localized
  disposition: Localized
  interpretation: Localized
  molecule: Molecule
}

const profiles: Record<DrugName, Profile> = {
  Lithium: {
    question: {
      en: 'How might lithium affect neuronal activity?',
      pt: 'Como o lítio pode afetar a atividade neuronal?',
    },
    label: 'lithium',
    trial: 'keck',
    action: {
      en: 'The US label describes lithium’s mood-stabilizing mechanism as unknown.',
      pt: 'A bula americana (FDA) descreve o mecanismo estabilizador de humor do lítio como desconhecido.',
    },
    disposition: {
      en: 'The kidneys account for most lithium elimination.',
      pt: 'Os rins são responsáveis pela maior parte da eliminação do lítio.',
    },
    interpretation: {
      en: 'Keck and colleagues reported changes in manic symptoms at week 3. The abstract does not establish which cellular process explains those changes.',
      pt: 'Keck e colegas relataram mudanças nos sintomas maníacos na semana 3. O resumo não estabelece qual processo celular explica essas mudanças.',
    },
    molecule: {
      file: 'lithium.png', cid: 11125, formula: 'CLi₂O₃', mw: '73.9 g/mol',
      compound: { en: 'Lithium carbonate', pt: 'Carbonato de lítio' },
    },
  },
  Aripiprazole: {
    question: {
      en: 'Which receptors might contribute to aripiprazole’s effects?',
      pt: 'Quais receptores podem contribuir para os efeitos do aripiprazol?',
    },
    label: 'aripiprazole',
    trial: 'keck',
    action: {
      en: 'The therapeutic mechanism remains uncertain. The US label proposes partial agonism at dopamine D₂ and serotonin 5-HT₁A receptors alongside antagonism at serotonin 5-HT₂A receptors.',
      pt: 'O mecanismo terapêutico permanece incerto. A bula da FDA propõe agonismo parcial nos receptores de dopamina D₂ e serotonina 5-HT₁A junto a antagonismo nos receptores 5-HT₂A.',
    },
    disposition: {
      en: 'The liver enzymes CYP2D6 and CYP3A4 participate in aripiprazole metabolism.',
      pt: 'As enzimas hepáticas CYP2D6 e CYP3A4 participam do metabolismo do aripiprazol.',
    },
    interpretation: {
      en: 'Keck and colleagues measured changes in manic symptoms at week 3. Their abstract reports no test of whether receptor activity mediated those changes.',
      pt: 'Keck e colegas mediram mudanças nos sintomas maníacos na semana 3. O resumo não testa se a atividade nos receptores mediou essas mudanças.',
    },
    molecule: {
      file: 'aripiprazole.png', cid: 60795, formula: 'C₂₃H₂₇Cl₂N₃O₂', mw: '448.4 g/mol',
      compound: { en: 'Aripiprazole', pt: 'Aripiprazol' },
    },
  },
  Lamotrigine: {
    question: {
      en: 'What do laboratory studies suggest about lamotrigine?',
      pt: 'O que estudos de laboratório sugerem sobre a lamotrigina?',
    },
    label: 'lamotrigine',
    trial: 'calabrese',
    action: {
      en: 'The therapeutic mechanism remains uncertain. In laboratory experiments, inhibition of voltage-sensitive sodium channels may affect glutamate release. The role of this effect in bipolar maintenance treatment is unresolved.',
      pt: 'O mecanismo terapêutico permanece incerto. Em experimentos laboratoriais, a inibição de canais de sódio sensíveis à voltagem pode afetar a liberação de glutamato. O papel desse efeito na manutenção bipolar segue não resolvido.',
    },
    disposition: {
      en: 'Glucuronidation is the main route by which the body metabolizes lamotrigine.',
      pt: 'A glicuronidação é a principal via pela qual o organismo metaboliza a lamotrigina.',
    },
    interpretation: {
      en: 'Calabrese and colleagues measured the time until additional drug treatment for a mood episode. Participants had already stabilized during an open-label lamotrigine phase.',
      pt: 'Calabrese e colegas mediram o tempo até a necessidade de medicação adicional para um episódio de humor. Os participantes já haviam estabilizado em uma fase aberta com lamotrigina.',
    },
    molecule: {
      file: 'lamotrigine.png', cid: 3878, formula: 'C₉H₇Cl₂N₅', mw: '256.09 g/mol',
      compound: { en: 'Lamotrigine', pt: 'Lamotrigina' },
    },
  },
  Lurasidone: {
    question: {
      en: 'What might contribute to lurasidone’s effects?',
      pt: 'O que pode contribuir para os efeitos da lurasidona?',
    },
    label: 'lurasidone',
    trial: 'loebel',
    action: {
      en: 'The therapeutic mechanism remains uncertain. The US label proposes that antagonism at dopamine D₂ and serotonin 5-HT₂A receptors may contribute to effects in bipolar depression.',
      pt: 'O mecanismo terapêutico permanece incerto. A bula da FDA propõe que o antagonismo nos receptores de dopamina D₂ e serotonina 5-HT₂A pode contribuir para os efeitos na depressão bipolar.',
    },
    disposition: {
      en: 'CYP3A4 is the main enzyme involved in lurasidone metabolism.',
      pt: 'A CYP3A4 é a principal enzima envolvida no metabolismo da lurasidona.',
    },
    interpretation: {
      en: 'Loebel and colleagues measured the change in depression scores after six weeks in bipolar I disorder. That endpoint does not establish long-term prevention of mood episodes.',
      pt: 'Loebel e colegas mediram a variação nos escores de depressão após seis semanas no transtorno bipolar I. Esse desfecho não estabelece prevenção de episódios a longo prazo.',
    },
    molecule: {
      file: 'lurasidone.png', cid: 213046, formula: 'C₂₈H₃₆N₄O₂S', mw: '492.7 g/mol',
      compound: { en: 'Lurasidone', pt: 'Lurasidona' },
    },
  },
  Quetiapine: {
    question: {
      en: 'Which receptors might contribute to quetiapine’s effects?',
      pt: 'Quais receptores podem contribuir para os efeitos da quetiapina?',
    },
    label: 'quetiapine',
    trial: 'bowden',
    action: {
      en: 'The therapeutic mechanism remains uncertain. The US label proposes a role for antagonism at dopamine D₂ and serotonin 5-HT₂ receptors.',
      pt: 'O mecanismo terapêutico permanece incerto. A bula da FDA propõe um papel para o antagonismo nos receptores de dopamina D₂ e serotonina 5-HT₂.',
    },
    disposition: {
      en: 'The liver extensively metabolizes quetiapine. CYP3A4 inhibitors can increase exposure and inducers can decrease it.',
      pt: 'O fígado metaboliza extensivamente a quetiapina. Inibidores da CYP3A4 podem aumentar a exposição e indutores podem reduzi-la.',
    },
    interpretation: {
      en: 'Bowden and colleagues measured changes in manic symptoms at day 21. Their abstract reports no test of whether receptor activity mediated those changes.',
      pt: 'Bowden e colegas mediram mudanças nos sintomas maníacos no dia 21. O resumo não relata teste de mediação por atividade em receptores.',
    },
    molecule: {
      file: 'quetiapine.png', cid: 5002, formula: 'C₂₁H₂₅N₃O₂S', mw: '383.5 g/mol',
      compound: { en: 'Quetiapine', pt: 'Quetiapina' },
    },
  },
  Divalproex: {
    question: {
      en: 'What is known about valproate’s mechanism in bipolar mania?',
      pt: 'O que se sabe sobre o mecanismo do valproato na mania bipolar?',
    },
    label: 'divalproex',
    trial: 'bowden2006',
    action: {
      en: 'The therapeutic mechanism remains uncertain. Divalproex sodium dissociates to the valproate ion in the gastrointestinal tract; the US label notes that its therapeutic mechanisms have not been established, though increased brain GABA concentrations have been suggested in epilepsy.',
      pt: 'O mecanismo terapêutico permanece incerto. O divalproato de sódio dissocia-se no íon valproato no trato gastrointestinal; a bula da FDA observa que seus mecanismos terapêuticos não foram estabelecidos, embora o aumento de GABA cerebral tenha sido sugerido na epilepsia.',
    },
    disposition: {
      en: 'Extended-release divalproex tablets show lower average bioavailability than equal total daily doses of delayed-release divalproex tablets.',
      pt: 'Comprimidos de liberação prolongada (ER) de divalproato apresentam biodisponibilidade média menor do que doses diárias totais iguais da formulação de liberação retardada.',
    },
    interpretation: {
      en: 'Bowden and colleagues measured Mania Rating Scale (MRS) response at day 21 in hospitalized patients. That trial does not establish which cellular pathway accounted for symptom reduction.',
      pt: 'Bowden e colegas mediram a resposta na escala MRS no dia 21 em pacientes hospitalizados. O ensaio não estabelece qual via celular explicou a redução dos sintomas.',
    },
    molecule: {
      file: 'divalproex.png', cid: 3121, formula: 'C₈H₁₆O₂', mw: '144.21 g/mol',
      compound: { en: 'Valproic acid (active valproate moiety)', pt: 'Ácido valproico (fração ativa do valproato)' },
    },
  },
  Olanzapine: {
    question: {
      en: 'Which receptors are proposed for olanzapine?',
      pt: 'Quais receptores são propostos para a olanzapina?',
    },
    label: 'olanzapine',
    trial: 'tohen2008',
    action: {
      en: 'The therapeutic mechanism remains uncertain. The US label states the mechanism is unclear in the listed indications and proposes that efficacy in schizophrenia could be mediated through dopamine and serotonin 5-HT₂ antagonism.',
      pt: 'O mecanismo terapêutico permanece incerto. A bula da FDA afirma que o mecanismo não é claro nas indicações listadas e propõe que a eficácia na esquizofrenia poderia ser mediada por antagonismo dopaminérgico e de serotonina 5-HT₂.',
    },
    disposition: {
      en: 'Olanzapine undergoes extensive first-pass metabolism (roughly 40% before reaching systemic circulation), with a mean elimination half-life of about 30 hours (21 to 54 hours).',
      pt: 'A olanzapina sofre extenso metabolismo de primeira passagem (cerca de 40% antes da circulação sistêmica), com meia-vida média de eliminação em torno de 30 horas (21 a 54 horas).',
    },
    interpretation: {
      en: 'Tohen and colleagues measured week-3 YMRS change in mild to moderate mania. Their abstract does not test receptor occupancy or establish which pathway mediated clinical change.',
      pt: 'Tohen e colegas mediram a variação na YMRS na semana 3 em mania leve a moderada. O resumo não testa ocupação de receptores nem estabelece qual via mediou a mudança clínica.',
    },
    molecule: {
      file: 'olanzapine.png', cid: 135398745, formula: 'C₁₇H₂₀N₄S', mw: '312.4 g/mol',
      compound: { en: 'Olanzapine', pt: 'Olanzapina' },
    },
  },
  Carbamazepine: {
    question: {
      en: 'What is established about carbamazepine in bipolar mania?',
      pt: 'O que está estabelecido sobre a carbamazepina na mania bipolar?',
    },
    label: 'carbamazepine',
    trial: 'weisler2004',
    action: {
      en: 'The therapeutic mechanism remains uncertain. The US label states that the mechanism of action of extended-release carbamazepine in acute manic or mixed episodes of bipolar disorder is unclear.',
      pt: 'O mecanismo terapêutico permanece incerto. A bula da FDA afirma que o mecanismo de ação da carbamazepina de liberação prolongada em episódios maníacos ou mistos agudos do transtorno bipolar não é claro.',
    },
    disposition: {
      en: 'Carbamazepine is primarily metabolized in the liver, with CYP3A4 as the major isoform forming carbamazepine-10,11-epoxide, and is about 76% bound to plasma proteins.',
      pt: 'A carbamazepina é metabolizada principalmente no fígado, sendo a CYP3A4 a principal isoforma formadora do metabólito carbamazepina-10,11-epóxido, com cerca de 76% de ligação a proteínas plasmáticas.',
    },
    interpretation: {
      en: 'Weisler and colleagues measured week-3 YMRS responder rates with extended-release carbamazepine capsules. Clinical response does not identify the underlying molecular target.',
      pt: 'Weisler e colegas mediram taxas de resposta na YMRS na semana 3 com cápsulas de carbamazepina de liberação prolongada. A resposta clínica não identifica o alvo molecular subjacente.',
    },
    molecule: {
      file: 'carbamazepine.png', cid: 2554, formula: 'C₁₅H₁₂N₂O', mw: '236.27 g/mol',
      compound: { en: 'Carbamazepine', pt: 'Carbamazepina' },
    },
  },
  Cariprazine: {
    question: {
      en: 'How do cariprazine and its active metabolites behave?',
      pt: 'Como se comportam a cariprazina e seus metabólitos ativos?',
    },
    label: 'cariprazine',
    trial: 'durgam2016',
    action: {
      en: 'The therapeutic mechanism remains uncertain. The US label describes the mechanism as unknown and proposes partial agonism at dopamine D₂ and serotonin 5-HT₁A receptors with antagonism at 5-HT₂A receptors.',
      pt: 'O mecanismo terapêutico permanece incerto. A bula da FDA descreve o mecanismo como desconhecido e propõe agonismo parcial nos receptores de dopamina D₂ e serotonina 5-HT₁A com antagonismo nos receptores 5-HT₂A.',
    },
    disposition: {
      en: 'Activity is thought to involve cariprazine and two pharmacologically active metabolites, DCAR and DDCAR; mean half-lives are 2–4 days for cariprazine, 1–2 days for DCAR and roughly 1–3 weeks for DDCAR.',
      pt: 'Acredita-se que a atividade envolva a cariprazina e dois metabólitos farmacologicamente ativos, DCAR e DDCAR; as meias-vidas médias são de 2–4 dias para cariprazina, 1–2 dias para DCAR e cerca de 1–3 semanas para DDCAR.',
    },
    interpretation: {
      en: 'Durgam and colleagues measured week-6 MADRS differences versus placebo in bipolar I depression. The abstract does not test which receptor or metabolite accounted for the observed effect.',
      pt: 'Durgam e colegas mediram diferenças na MADRS na semana 6 versus placebo na depressão bipolar I. O resumo não testa qual receptor ou metabólito respondeu pelo efeito observado.',
    },
    molecule: {
      file: 'cariprazine.png', cid: 11154555, formula: 'C₂₁H₃₂Cl₂N₄O', mw: '427.4 g/mol',
      compound: { en: 'Cariprazine', pt: 'Cariprazina' },
    },
  },
}

function LithiumEvidence() {
  const { lang } = useLang()
  const pt = lang === 'pt'
  return <>
    <section>
      <h3><FlaskConical aria-hidden/>{pt ? 'Experimentos enzimáticos' : 'Enzyme experiments'}</h3>
      <p>{pt
        ? 'Klein e Melton observaram que o lítio inibiu a glicogênio sintase quinase 3β (GSK-3β) e estudaram efeitos no desenvolvimento em organismos-modelo. Esses achados sustentam uma hipótese molecular, mas não estabelecem por que os sintomas mudam em pessoas.'
        : 'Klein and Melton observed that lithium inhibited glycogen synthase kinase 3β and studied developmental effects in model organisms. These findings support a molecular hypothesis. They cannot establish why symptoms changed in people.'}</p>
      <Cite source="klein"/>
    </section>
    <section>
      <h3><Microscope aria-hidden/>{pt ? 'Neurônios cultivados' : 'Cultured neurons'}</h3>
      <p>{pt
        ? 'Mertens e colegas cultivaram neurônios derivados de células-tronco pluripotentes induzidas (iPSC). O lítio reduziu disparos excessivos em células de doadores que haviam respondido clinicamente ao lítio. Essa observação em cultura não consegue, por si só, prever a resposta de um paciente.'
        : 'Mertens and colleagues grew neurons from induced pluripotent stem cells. Lithium reduced excessive firing in cells from donors who had responded clinically to lithium. This observation in culture cannot by itself predict a patient’s response.'}</p>
      <Cite source="mertens"/>
    </section>
  </>
}

export function Mechanisms() {
  const { lang, t } = useLang()
  const [drug, setDrug] = useState<DrugName>('Lithium')
  const profile = profiles[drug]
  const mol = profile.molecule
  return <>
    <PharmacologyMap selectedDrug={drug} onSelectDrug={setDrug} />
    <div className="filters mechanism-filter">
      <div className="trials" role="group" aria-label={lang === 'pt' ? 'Perfil do fármaco' : 'Drug profile'}>
        {drugs.map(name => <button key={name} aria-pressed={name === drug} onClick={() => setDrug(name)}>{name}</button>)}
      </div>
    </div>
    <div className="paper mechanisms" aria-live="polite">
      <div>
        <h2>{profile.question[lang]}</h2>
        <section>
          <h3>{t('mech_therapeutic')}</h3>
          <p>{profile.action[lang]}</p>
          <Cite source={profile.label}/>
        </section>
        {drug === 'Lithium' && <LithiumEvidence/>}
        <figure className="molecule-card">
          <div className="molecule-img">
            <img src={`/molecules/${mol.file}`} alt={`2D chemical structure of ${mol.compound.en}`} width={220} height={147} />
          </div>
          <figcaption>
            <strong>{t('mech_molecule')} · {mol.compound[lang]}</strong>
            <span>{mol.formula} · {mol.mw}</span>
            <a className="source-link" href={`https://pubchem.ncbi.nlm.nih.gov/compound/${mol.cid}`}
              target="_blank" rel="noopener noreferrer">
              {t('mech_pubchem')} {mol.cid}<ArrowUpRight size={14} aria-hidden/>
            </a>
          </figcaption>
        </figure>
      </div>
      <aside>
        <h2>{t('mech_pk')}</h2>
        <p>{profile.disposition[lang]}</p>
        <Cite source={profile.label}/>
        <section>
          <h3><UsersRound aria-hidden/>{t('mech_human_trial')}</h3>
          <p>{profile.interpretation[lang]}</p>
          <Cite source={profile.trial}/>
        </section>
      </aside>
    </div>
  </>
}
