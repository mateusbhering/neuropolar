import { useEffect, useState } from 'react'
import { ArrowRight, RotateCw } from 'lucide-react'

type WindowCounts = { n: number; tagged: number }

type Report = {
  lakehouse: { revision: string; bronze: number; silver: number; gold: number; missing: number }
  screening: {
    panel: number
    omitted: number
    metadata_sha256: string
    duplicate_reports_removed: number
    train: WindowCounts
    test: WindowCounts
    average_precision: { constant: number; keyword: number; tfidf_logistic: number }
    model_top_fifth: { reviewed: number; hits: number; missed: number; precision: number; recall: number }
  }
}

function validReport(value: unknown): value is Report {
  const report = value as Report | null
  const l = report?.lakehouse
  const s = report?.screening
  const q = s?.model_top_fifth
  const ap = s?.average_precision
  if (!l || !s?.train || !s.test || !q || !ap) return false
  const counts = [l.bronze, l.silver, l.gold, l.missing, s.panel, s.omitted,
    s.duplicate_reports_removed, s.train.n, s.train.tagged, s.test.n, s.test.tagged,
    q.reviewed, q.hits, q.missed]
  const fractions = [ap.constant, ap.keyword, ap.tfidf_logistic, q.precision, q.recall]
  return typeof l.revision === 'string' && !!l.revision && typeof s.metadata_sha256 === 'string'
    && counts.every(n => Number.isSafeInteger(n) && n >= 0)
    && fractions.every(x => Number.isFinite(x) && x >= 0 && x <= 1)
    && l.missing <= l.gold && q.hits + q.missed === s.test.tagged
    && q.hits <= q.reviewed && q.reviewed === Math.ceil(s.test.n / 5)
    && s.train.tagged <= s.train.n && s.test.tagged <= s.test.n
    && s.panel === s.omitted + s.duplicate_reports_removed + s.train.n + s.test.n
}

function Experiment({lakehouse, screening}: Report) {
  const { train, test, average_precision: ap, model_top_fifth: queue } = screening
  const rows = [
    ['Constant score', ap.constant],
    ['Keyword rule', ap.keyword],
    ['TF-IDF + logistic regression', ap.tfidf_logistic],
  ] as const

  return <div className="lab">
    <section>
      <h2>Trial data pipeline</h2>
      <p>How the curated trial snapshot becomes within-study comparisons against placebo.</p>
      <ol className="stages">
        <li>Bronze<strong>{lakehouse.bronze} snapshot{lakehouse.bronze !== 1 && 's'}</strong></li>
        <li><ArrowRight aria-hidden/>Silver<strong>{lakehouse.silver} trial arms</strong></li>
        <li><ArrowRight aria-hidden/>Gold<strong>{lakehouse.gold} contrasts</strong></li>
      </ol>
      <p className="pipeline-note">Missing response differences in the gold table · {lakehouse.missing} of {lakehouse.gold}. Missing values remain empty.</p>
    </section>
    <section>
      <h2>Literature screening</h2>
      <p>This separate experiment uses English title words to predict which articles carry the PubMed <a href="https://pubmed.ncbi.nlm.nih.gov/help/">Randomized Controlled Trial tag</a>. It prioritizes papers for review and makes no predictions about patients.</p>
      <div className="split">
        <div><span>2014–2020 &nbsp; Training</span>{train.n} titles, {train.tagged} tagged</div>
        <div><span>2021–2023 &nbsp; Holdout</span>{test.n} titles, {test.tagged} tagged</div>
      </div>
      <div className="paper">
        <figure>
          <h3>Holdout average precision</h3>
          <figcaption>Ranking performance across the full queue on a scale from 0 to 1. Higher is better.</figcaption>
          <dl className="rankings">
            {rows.map(([method, score]) => <div key={method}>
              <dt>{method}</dt>
              <dd><span aria-hidden><i style={{width: score * 100 + '%'}}/></span>{score.toFixed(3)}</dd>
            </div>)}
          </dl>
          <a href="https://scikit-learn.org/stable/modules/generated/sklearn.metrics.average_precision_score.html">How average precision works</a>
        </figure>
        <aside>
          <h3>First 20% of the model queue</h3>
          <p>Reading the top {queue.reviewed} of {test.n} titles would find {queue.hits} of {test.tagged} tagged records and miss {queue.missed}.</p>
          <dl className="budget">
            <div><dt>Precision</dt><dd>{(queue.precision * 100).toFixed(1)}%</dd></div>
            <div><dt>Recall</dt><dd>{(queue.recall * 100).toFixed(1)}%</dd></div>
          </dl>
          <p>Keep all records available for human review. A missing tag cannot rule out an eligible trial.</p>
        </aside>
      </div>
      <p>One retrospective split by journal issue year, with no external validation. Title selection, indexing gaps and undetected duplicate reports may affect performance. Scores indicate reading order. They do not estimate eligibility probabilities.</p>
      <details>
        <summary>Record selection and data versions</summary>
        <p>Of {screening.panel.toLocaleString('en-US')} PubMed records, the parser skipped {screening.omitted}. Another {screening.duplicate_reports_removed} records shared a normalized title, DOI or detected trial identifier and were excluded. Only the training window supplied words and two-word phrases for the model.</p>
        <dl>
          <dt>Trial snapshot revision</dt><dd>{lakehouse.revision}</dd>
          <dt>Screening metadata SHA-256</dt><dd>{screening.metadata_sha256}</dd>
        </dl>
      </details>
    </section>
  </div>
}

export function Lab() {
  const [data, setData] = useState<Report>()
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      const response = await fetch('/api/lab', {signal: controller.signal})
      if (!response.ok) throw new Error('Unavailable report')
      const report = await response.json()
      if (!validReport(report)) throw new Error('Incomplete report')
      if (!controller.signal.aborted) setData(report)
    }
    load().catch(() => {
      if (!controller.signal.aborted) setFailed(true)
    })
    return () => controller.abort()
  }, [attempt])
  if (failed) return <section role="alert" className="empty">
    <p>Could not load a complete lab report. Check the API and screening report.</p>
    <button onClick={() => {setFailed(false); setAttempt(attempt + 1)}}><RotateCw size={15}/>Retry</button>
  </section>
  return data ? <Experiment {...data}/> : <p role="status">Loading the lab report…</p>
}
