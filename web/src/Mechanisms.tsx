import { useState } from 'react'
import { ArrowUpRight, FlaskConical, Microscope, UsersRound } from 'lucide-react'

// Keep the labels and study identifiers aligned with docs/science/references.md.
const sources = {
  calabrese: ['Calabrese et al. (2003)', 'https://pubmed.ncbi.nlm.nih.gov/14628976/'],
  loebel: ['Loebel et al. (2014)', 'https://pubmed.ncbi.nlm.nih.gov/24170180/'],
  lamotrigine: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=d7e3572d-56fe-4727-2bb4-013ccca22678'],
  lurasidone: ['DailyMed §§12.1, 12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=afad3051-9df2-4c54-9684-e8262a133af8'],
  bowden: ['Bowden et al. (2005)', 'https://pubmed.ncbi.nlm.nih.gov/15669897/'],
  keck: ['Keck et al. (2009)', 'https://pubmed.ncbi.nlm.nih.gov/18835043/'],
  lithium: ['DailyMed §§8.6, 12.1–12.3', 'https://www.dailymed.nlm.nih.gov/dailymed/fda/fdaDrugXsl.cfm?setid=266b92c5-867a-d024-e063-6394a90a3875&type=display'],
  aripiprazole: ['DailyMed §§12.1–12.3', 'https://www.dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=a280fe6a-18c7-48d1-bbfb-b6d7c7b58cf3'],
  quetiapine: ['DailyMed §§7.1, 12.1–12.3', 'https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=da5c118f-404c-4453-aa10-a8656b1d7501'],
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

const drugs = ['Lithium', 'Aripiprazole', 'Quetiapine', 'Lamotrigine', 'Lurasidone'] as const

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
