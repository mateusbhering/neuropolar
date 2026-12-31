import { useState } from 'react'
import { ArrowUpRight, FlaskConical, Microscope, UsersRound } from 'lucide-react'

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

function Cite({ source }: {source: Citation}) {
  const [label, url] = sources[source]
  return <a className="source-link" href={url} target="_blank" rel="noopener noreferrer">
    {label}<ArrowUpRight size={15} aria-hidden/>
  </a>
}

const drugs = [
  'Lithium', 'Aripiprazole', 'Quetiapine', 'Lamotrigine', 'Lurasidone',
  'Divalproex', 'Olanzapine', 'Carbamazepine', 'Cariprazine',
] as const

type Profile = {
  question: string
  label: Citation
  trial: Citation
  action: string
  disposition: string
  interpretation: string
}

const profiles: Record<typeof drugs[number], Profile> = {
  Lithium: {
    question: 'How might lithium affect neuronal activity?',
    label: 'lithium',
    trial: 'keck',
    action: 'The US label describes lithium’s mood-stabilizing mechanism as unknown.',
    disposition: 'The kidneys account for most lithium elimination.',
    interpretation: 'Keck and colleagues reported changes in manic symptoms at week 3. The abstract does not establish which cellular process explains those changes.',
  },
  Aripiprazole: {
    question: 'Which receptors might contribute to aripiprazole’s effects?',
    label: 'aripiprazole',
    trial: 'keck',
    action: 'The therapeutic mechanism remains uncertain. The US label proposes partial agonism at dopamine D₂ and serotonin 5-HT₁A receptors alongside antagonism at serotonin 5-HT₂A receptors.',
    disposition: 'The liver enzymes CYP2D6 and CYP3A4 participate in aripiprazole metabolism.',
    interpretation: 'Keck and colleagues measured changes in manic symptoms at week 3. Their abstract reports no test of whether receptor activity mediated those changes.',
  },
  Lamotrigine: {
    question: 'What do laboratory studies suggest about lamotrigine?',
    label: 'lamotrigine',
    trial: 'calabrese',
    action: 'The therapeutic mechanism remains uncertain. In laboratory experiments, inhibition of voltage-sensitive sodium channels may affect glutamate release. The role of this effect in bipolar maintenance treatment is unresolved.',
    disposition: 'Glucuronidation is the main route by which the body metabolizes lamotrigine.',
    interpretation: 'Calabrese and colleagues measured the time until additional drug treatment for a mood episode. Participants had already stabilized during an open-label lamotrigine phase.',
  },
  Lurasidone: {
    question: 'What might contribute to lurasidone’s effects?',
    label: 'lurasidone',
    trial: 'loebel',
    action: 'The therapeutic mechanism remains uncertain. The US label proposes that antagonism at dopamine D₂ and serotonin 5-HT₂A receptors may contribute to effects in bipolar depression.',
    disposition: 'CYP3A4 is the main enzyme involved in lurasidone metabolism.',
    interpretation: 'Loebel and colleagues measured the change in depression scores after six weeks in bipolar I disorder. That endpoint does not establish long-term prevention of mood episodes.',
  },
  Quetiapine: {
    question: 'Which receptors might contribute to quetiapine’s effects?',
    label: 'quetiapine',
    trial: 'bowden',
    action: 'The therapeutic mechanism remains uncertain. The US label proposes a role for antagonism at dopamine D₂ and serotonin 5-HT₂ receptors.',
    disposition: 'The liver extensively metabolizes quetiapine. CYP3A4 inhibitors can increase exposure and inducers can decrease it.',
    interpretation: 'Bowden and colleagues measured changes in manic symptoms at day 21. Their abstract reports no test of whether receptor activity mediated those changes.',
  },
  Divalproex: {
    question: 'What is known about valproate’s mechanism in bipolar mania?',
    label: 'divalproex',
    trial: 'bowden2006',
    action: 'The therapeutic mechanism remains uncertain. Divalproex sodium dissociates to the valproate ion in the gastrointestinal tract; the US label notes that its therapeutic mechanisms have not been established, though increased brain GABA concentrations have been suggested in epilepsy.',
    disposition: 'Extended-release divalproex tablets show lower average bioavailability than equal total daily doses of delayed-release divalproex tablets.',
    interpretation: 'Bowden and colleagues measured Mania Rating Scale (MRS) response at day 21 in hospitalized patients. That trial does not establish which cellular pathway accounted for symptom reduction.',
  },
  Olanzapine: {
    question: 'Which receptors are proposed for olanzapine?',
    label: 'olanzapine',
    trial: 'tohen2008',
    action: 'The therapeutic mechanism remains uncertain. The US label states the mechanism is unclear and proposes a combination of dopamine and serotonin 5-HT₂ receptor antagonism.',
    disposition: 'Olanzapine undergoes extensive first-pass metabolism (roughly 40% before reaching systemic circulation), with a mean elimination half-life of about 30 hours (21 to 54 hours).',
    interpretation: 'Tohen and colleagues measured week-3 YMRS change in mild to moderate mania. Their abstract does not test receptor occupancy or establish which pathway mediated clinical change.',
  },
  Carbamazepine: {
    question: 'What is established about carbamazepine in bipolar mania?',
    label: 'carbamazepine',
    trial: 'weisler2004',
    action: 'The therapeutic mechanism remains uncertain. The US label states that the mechanism of action of extended-release carbamazepine in acute manic or mixed episodes of bipolar disorder is unclear.',
    disposition: 'Carbamazepine is primarily metabolized in the liver, with CYP3A4 as the major isoform forming carbamazepine-10,11-epoxide, and is about 76% bound to plasma proteins.',
    interpretation: 'Weisler and colleagues measured week-3 YMRS responder rates with extended-release carbamazepine capsules. Clinical response does not identify the underlying molecular target.',
  },
  Cariprazine: {
    question: 'How do cariprazine and its active metabolites behave?',
    label: 'cariprazine',
    trial: 'durgam2016',
    action: 'The therapeutic mechanism remains uncertain. The US label describes the mechanism as unknown and proposes partial agonism at dopamine D₂ and serotonin 5-HT₁A receptors with antagonism at 5-HT₂A receptors.',
    disposition: 'Activity is thought to involve cariprazine and two pharmacologically active metabolites, DCAR and DDCAR; mean half-lives are 2–4 days for cariprazine, 1–2 days for DCAR and roughly 1–3 weeks for DDCAR.',
    interpretation: 'Durgam and colleagues measured week-6 MADRS differences versus placebo in bipolar I depression. The abstract does not test which receptor or metabolite accounted for the observed effect.',
  },
}

function LithiumEvidence() {
  return <>
    <section>
      <h3><FlaskConical aria-hidden/>Enzyme experiments</h3>
      <p>Klein and Melton observed that lithium inhibited glycogen synthase kinase 3β and studied developmental effects in model organisms. These findings support a molecular hypothesis. They cannot establish why symptoms changed in people.</p>
      <Cite source="klein"/>
    </section>
    <section>
      <h3><Microscope aria-hidden/>Cultured neurons</h3>
      <p>Mertens and colleagues grew neurons from induced pluripotent stem cells. Lithium reduced excessive firing in cells from donors who had responded clinically to lithium. This observation in culture cannot by itself predict a patient’s response.</p>
      <Cite source="mertens"/>
    </section>
  </>
}

export function Mechanisms() {
  const [drug, setDrug] = useState<typeof drugs[number]>('Lithium')
  const profile = profiles[drug]
  return <>
    <div className="filters mechanism-filter">
      <div className="trials" role="group" aria-label="Drug profile">
        {drugs.map(name => <button key={name} aria-pressed={name === drug} onClick={() => setDrug(name)}>{name}</button>)}
      </div>
    </div>
    <div className="paper mechanisms" aria-live="polite">
      <div>
        <h2>{profile.question}</h2>
        <section>
          <h3>Therapeutic mechanism</h3>
          <p>{profile.action}</p>
          <Cite source={profile.label}/>
        </section>
        {drug === 'Lithium' && <LithiumEvidence/>}
      </div>
      <aside>
        <h2>Pharmacokinetics</h2>
        <p>{profile.disposition}</p>
        <Cite source={profile.label}/>
        <section>
          <h3><UsersRound aria-hidden/>Human trial</h3>
          <p>{profile.interpretation}</p>
          <Cite source={profile.trial}/>
        </section>
      </aside>
    </div>
  </>
}
