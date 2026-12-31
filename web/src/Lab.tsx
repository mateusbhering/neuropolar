import { useEffect, useState } from 'react'
import { ArrowRight, RotateCw } from 'lucide-react'
import { useLang } from './i18n'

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
  const { lang } = useLang()
  const pt = lang === 'pt'
  const { train, test, average_precision: ap, model_top_fifth: queue } = screening
  const rows = [
    [pt ? 'Pontuação constante' : 'Constant score', ap.constant],
    [pt ? 'Regra de palavras-chave' : 'Keyword rule', ap.keyword],
    [pt ? 'TF-IDF + regressão logística' : 'TF-IDF + logistic regression', ap.tfidf_logistic],
  ] as const

  return <div className="lab">
    <section>
      <h2>{pt ? 'Pipeline de dados dos ensaios' : 'Trial data pipeline'}</h2>
      <p>{pt
        ? 'Como o snapshot curado dos ensaios se transforma em comparações contra placebo dentro de cada estudo.'
        : 'How the curated trial snapshot becomes within-study comparisons against placebo.'}</p>
      <ol className="stages">
        <li>Bronze<strong>{lakehouse.bronze} {pt ? (lakehouse.bronze === 1 ? 'snapshot' : 'snapshots') : `snapshot${lakehouse.bronze !== 1 ? 's' : ''}`}</strong></li>
        <li><ArrowRight aria-hidden/>Silver<strong>{lakehouse.silver} {pt ? 'braços de ensaio' : 'trial arms'}</strong></li>
        <li><ArrowRight aria-hidden/>Gold<strong>{lakehouse.gold} {pt ? 'contrastes' : 'contrasts'}</strong></li>
      </ol>
      <p className="pipeline-note">{pt
        ? `Diferenças de resposta ausentes na tabela gold · ${lakehouse.missing} de ${lakehouse.gold}. Valores ausentes permanecem vazios.`
        : `Missing response differences in the gold table · ${lakehouse.missing} of ${lakehouse.gold}. Missing values remain empty.`}</p>
    </section>
    <section>
      <h2>{pt ? 'Triagem bibliográfica' : 'Literature screening'}</h2>
      <p>{pt ? <>Este experimento separado usa palavras dos títulos em inglês para prever quais artigos carregam a tag <a href="https://pubmed.ncbi.nlm.nih.gov/help/">Randomized Controlled Trial</a> do PubMed. Ele prioriza artigos para revisão humana e não faz predições sobre pacientes.</>
        : <>This separate experiment uses English title words to predict which articles carry the PubMed <a href="https://pubmed.ncbi.nlm.nih.gov/help/">Randomized Controlled Trial tag</a>. It prioritizes papers for review and makes no predictions about patients.</>}</p>
      <div className="split">
        <div><span>{pt ? '2014–2020 \u00a0 Treino' : '2014–2020 \u00a0 Training'}</span>{train.n} {pt ? 'títulos' : 'titles'}, {train.tagged} {pt ? 'marcados' : 'tagged'}</div>
        <div><span>{pt ? '2021–2023 \u00a0 Validação' : '2021–2023 \u00a0 Holdout'}</span>{test.n} {pt ? 'títulos' : 'titles'}, {test.tagged} {pt ? 'marcados' : 'tagged'}</div>
      </div>
      <div className="paper">
        <figure>
          <h3>{pt ? 'Precisão média na validação' : 'Holdout average precision'}</h3>
          <figcaption>{pt
            ? 'Desempenho de ordenação ao longo de toda a fila em uma escala de 0 a 1. Quanto maior, melhor.'
            : 'Ranking performance across the full queue on a scale from 0 to 1. Higher is better.'}</figcaption>
          <dl className="rankings">
            {rows.map(([method, score]) => <div key={method}>
              <dt>{method}</dt>
              <dd><span aria-hidden><i style={{width: score * 100 + '%'}}/></span>{score.toFixed(3)}</dd>
            </div>)}
          </dl>
          <a href="https://scikit-learn.org/stable/modules/generated/sklearn.metrics.average_precision_score.html">
            {pt ? 'Como funciona a precisão média' : 'How average precision works'}
          </a>
        </figure>
        <aside>
          <h3>{pt ? 'Primeiros 20% da fila do modelo' : 'First 20% of the model queue'}</h3>
          <p>{pt
            ? `Ler os ${queue.reviewed} primeiros de ${test.n} títulos encontraria ${queue.hits} de ${test.tagged} registros marcados e deixaria ${queue.missed} de fora.`
            : `Reading the top ${queue.reviewed} of ${test.n} titles would find ${queue.hits} of ${test.tagged} tagged records and miss ${queue.missed}.`}</p>
          <dl className="budget">
            <div><dt>{pt ? 'Precisão' : 'Precision'}</dt><dd>{(queue.precision * 100).toFixed(1)}%</dd></div>
            <div><dt>{pt ? 'Revocação' : 'Recall'}</dt><dd>{(queue.recall * 100).toFixed(1)}%</dd></div>
          </dl>
          <p>{pt
            ? 'Mantenha todos os registros disponíveis para revisão humana. Uma tag ausente não exclui um ensaio elegível.'
            : 'Keep all records available for human review. A missing tag cannot rule out an eligible trial.'}</p>
        </aside>
      </div>
      <p>{pt
        ? 'Uma divisão retrospectiva por ano de publicação, sem validação externa. Seleção de títulos, lacunas de indexação e duplicatas não detectadas podem afetar o desempenho. Os escores indicam ordem de leitura, não probabilidade de elegibilidade.'
        : 'One retrospective split by journal issue year, with no external validation. Title selection, indexing gaps and undetected duplicate reports may affect performance. Scores indicate reading order. They do not estimate eligibility probabilities.'}</p>
      <details>
        <summary>{pt ? 'Seleção de registros e versões dos dados' : 'Record selection and data versions'}</summary>
        <p>{pt
          ? `De ${screening.panel.toLocaleString('pt-BR')} registros do PubMed, o parser ignorou ${screening.omitted}. Outros ${screening.duplicate_reports_removed} registros compartilhavam título normalizado, DOI ou identificador de ensaio e foram excluídos. Apenas a janela de treino forneceu palavras e bigramas para o modelo.`
          : `Of ${screening.panel.toLocaleString('en-US')} PubMed records, the parser skipped ${screening.omitted}. Another ${screening.duplicate_reports_removed} records shared a normalized title, DOI or detected trial identifier and were excluded. Only the training window supplied words and two-word phrases for the model.`}</p>
        <dl>
          <dt>{pt ? 'Revisão do snapshot de ensaios' : 'Trial snapshot revision'}</dt><dd>{lakehouse.revision}</dd>
          <dt>{pt ? 'SHA-256 dos metadados da triagem' : 'Screening metadata SHA-256'}</dt><dd>{screening.metadata_sha256}</dd>
        </dl>
      </details>
    </section>
  </div>
}

export function Lab() {
  const { lang, t } = useLang()
  const pt = lang === 'pt'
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
    <p>{pt
      ? 'Não foi possível carregar o relatório completo do laboratório. Verifique a API e o relatório de triagem.'
      : 'Could not load a complete lab report. Check the API and screening report.'}</p>
    <button onClick={() => {setFailed(false); setAttempt(attempt + 1)}}><RotateCw size={15}/>{t('retry')}</button>
  </section>
  return data ? <Experiment {...data}/> : <p role="status">{pt ? 'Carregando relatório do laboratório…' : 'Loading the lab report…'}</p>
}
