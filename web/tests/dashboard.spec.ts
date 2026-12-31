import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync('../data/curated/evidence.json', 'utf8'))

test('explore one study at a time and preserve missing outcomes', async ({ page }, info) => {
  await page.route('**/api/evidence', route => route.fulfill({json: data}))
  await page.goto('/')
  await page.getByRole('button', {name: /Keck/}).click()
  await expect(page.getByRole('table')).toContainText('46.8%')
  await expect(page.getByRole('table')).not.toContainText('Quetiapine')
  await expect(page.getByRole('link')).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/18835043/')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.evaluate(() => document.fonts.ready)
  const tick = page.locator('.scale').getByText('100%', {exact: true})
  expect(await tick.evaluate(e => e.getBoundingClientRect().height)).toBeLessThan(20)
  await page.screenshot({path: info.outputPath('first.png'), fullPage: true})
  await page.getByLabel('Drug in trial').selectOption('Quetiapine')
  await expect(page.getByRole('button', {name: /Keck/})).toHaveCount(0)
  await expect(page.getByRole('row', {name:/Lithium/})).toContainText('No data')
  await page.getByRole('button', {name: 'YMRS change'}).click()
  await expect(page.getByRole('row', {name:/Quetiapine/})).toContainText('-14.6')
  await page.getByRole('button', {name:'Use light mode'}).click()
  await page.screenshot({path: info.outputPath('light.png'), fullPage:true})
  await page.getByRole('button', {name: 'Sources'}).click()
  await expect(page.getByRole('link')).toHaveCount(data.studies.length)
  await page.getByRole('button', {name:'Methods'}).click()
  await expect(page.getByRole('heading', {name:'Reading the evidence'})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', {name: 'Use dark mode'})).toBeVisible()
})

test('reject malformed data and allow retry after network errors and empty results', async ({page}) => {
  const responses = [{status: 503}, {json: {studies: []}}, {json: {studies: [null]}}, {json: data}]
  await page.route('**/api/evidence', route => route.fulfill(responses.shift()!))
  await page.goto('/')
  const retry = page.getByRole('button', {name: 'Retry'})
  for (const label of ['Unable to load', 'No trials are available', 'unexpected format']) {
    await expect(page.getByRole('alert')).toContainText(label)
    await retry.click()
  }
  await expect(page.getByRole('table')).toBeVisible()
})

test('mechanism claims cite the bibliography and distinguish lab results from clinical evidence', async ({page}, info) => {
  const references = readFileSync('../docs/science/references.md', 'utf8') + readFileSync('../docs/science/phases.md', 'utf8')
  await page.route('**/api/evidence', route => route.fulfill({json: data}))
  await page.goto('/')
  await page.getByRole('button', {name:'Mechanisms'}).click()
  await expect(page.getByText(/mood-stabilizing mechanism as unknown/)).toBeVisible()
  await expect(page.getByRole('heading', {name:'Cultured neurons'})).toBeVisible()
  await expect(page.getByText(/cannot by itself predict/)).toBeVisible()
  await page.screenshot({path: info.outputPath('mechanisms.png'), fullPage:true})
  const urls = new Set<string>()
  const names = [
    'Lithium', 'Aripiprazole', 'Quetiapine', 'Lamotrigine', 'Lurasidone',
    'Divalproex', 'Olanzapine', 'Carbamazepine', 'Cariprazine',
  ]
  for (const name of names) {
    await page.getByRole('button', {name, exact:true}).click()
    await expect(page.getByRole('heading', {name:'Human trial'})).toBeVisible()
    if (name !== 'Lithium') {
      await expect(page.getByText(/therapeutic mechanism remains uncertain/)).toBeVisible()
      await expect(page.getByRole('heading', {name:'Cultured neurons'})).toHaveCount(0)
    }
    const links = await page.locator('.mechanisms p + a').evaluateAll(nodes => nodes.map(a => a.getAttribute('href')!))
    expect(links.length).toEqual(name === 'Lithium' ? 5 : 3)
    for (const link of links) {
      expect(references).toContain('(' + link + ')')
      urls.add(link)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  }
  expect(urls.size).toBe(19)
  await page.getByRole('button', {name:'Trial explorer'}).click()
  await expect(page.getByRole('table')).toBeVisible()
})

test('switch Trial Explorer across acute mania, bipolar depression and maintenance phases', async ({page}, info) => {
  const phasesRaw = JSON.parse(readFileSync('../data/curated/phases.json', 'utf8')).studies
  const phaseStudies = phasesRaw.map((s: {
    metric_type: string
    arms: Array<{label: string, drug: string, value: number | null, ci_low: number | null, ci_high: number | null, secondary_pct: number | null}>
  }) => {
    const control = s.arms.find(a => a.drug.toLowerCase() === 'placebo')!
    const contrasts = s.arms.filter(a => a !== control).map(a => ({
      label: a.label,
      drug: a.drug,
      value: a.value,
      placebo_value: s.metric_type === 'madrs_lsmd' ? 0.0 : s.metric_type === 'hazard_ratio' ? 1.0 : control.value,
      difference: s.metric_type === 'madrs_lsmd' ? a.value
        : s.metric_type === 'hazard_ratio' ? null
        : a.value === null || control.value === null ? null : Math.round((a.value - control.value) * 1e6) / 1e6,
      ci_low: a.ci_low,
      ci_high: a.ci_high,
      secondary_pct: a.secondary_pct,
      placebo_secondary_pct: control.secondary_pct,
      secondary_difference_pp: a.secondary_pct === null || control.secondary_pct === null
        ? null : Math.round((a.secondary_pct - control.secondary_pct) * 1e6) / 1e6,
    }))
    return {...s, contrasts}
  })
  await page.route('**/api/evidence', route => route.fulfill({json: data}))
  await page.route('**/api/phases', route => route.fulfill({json: {revision: 'rev', studies: phaseStudies}}))
  await page.goto('/')
  // New mania trials appear in Acute mania
  await page.getByLabel('Drug in trial').selectOption('Divalproex')
  await page.getByRole('button', {name: /Bowden et al\. \(2006\)/}).click()
  await expect(page.getByRole('table')).toContainText('48%')
  await page.getByRole('button', {name: /Tohen et al\. \(2008\)/}).click()
  await expect(page.getByRole('table')).toContainText('-9.4')
  await expect(page.getByRole('row', {name: /Divalproex/})).toContainText('No data')
  // Switch to Bipolar depression -> Lurasidone and Cariprazine
  await page.getByRole('button', {name: 'Bipolar depression'}).click()
  await expect(page.getByRole('heading', {name: 'Bipolar depression', exact: true})).toBeVisible()
  await page.getByRole('button', {name: /Loebel/}).click()
  await expect(page.getByRole('table')).toContainText('-15.4')
  await page.getByText('Compare with placebo').click()
  await expect(page.getByRole('table', {name: /Placebo comparisons for Loebel/})).toContainText('-4.7')
  await page.getByRole('button', {name: /Durgam/}).click()
  await expect(page.locator('table.bars')).toContainText('-4.0 (-6.3, -1.6)')
  await expect(page.getByRole('table', {name: /Placebo comparisons for Durgam/})).toContainText('-6.3 to -1.6')
  await page.screenshot({path: info.outputPath('depression.png'), fullPage: true})
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  // Filter to Lurasidone, then switch directly to Maintenance (regression: must not crash)
  await page.getByLabel('Drug in trial').selectOption('Lurasidone')
  await page.getByRole('button', {name: 'Maintenance'}).click()
  await expect(page.getByRole('heading', {name: 'Maintenance', exact: true})).toBeVisible()
  await page.getByRole('button', {name: /Calabrese/}).click()
  await expect(page.locator('table.bars')).toContainText('200 d')
  await expect(page.locator('table.bars')).toContainText('n = 221')
  await page.getByRole('button', {name: /Weisler/}).click()
  await expect(page.locator('table.bars')).toContainText('0.29 (0.23–0.38)')
  await page.getByRole('button', {name: /Tohen et al\. \(2006\)/}).click()
  await expect(page.locator('table.bars')).toContainText('174 d')
  await page.getByRole('button', {name: 'Relapse rate'}).click()
  await expect(page.locator('table.bars')).toContainText('46.7%')
  await page.screenshot({path: info.outputPath('maintenance.png'), fullPage: true})
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('interactive pharmacology map highlights targets/phases and EN/PT-BR toggle translates UI', async ({page}, info) => {
  await page.route('**/api/evidence', route => route.fulfill({json: data}))
  await page.goto('/')
  // Switch UI language to PT-BR and confirm persistence across reload
  await page.getByRole('button', {name: 'PT-BR', exact: true}).click()
  await expect(page.getByRole('heading', {name: 'Mania aguda', exact: true})).toBeVisible()
  await expect(page.getByRole('button', {name: 'Mecanismos', exact: true})).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', {name: 'Mania aguda', exact: true})).toBeVisible()
  // Open Mechanisms in PT-BR and interact with the Pharmacology Map
  await page.getByRole('button', {name: 'Mecanismos', exact: true}).click()
  await expect(page.getByRole('heading', {name: 'Mapa interativo de farmacologia'})).toBeVisible()
  await page.getByRole('button', {name: /Map target: Dopamina/}).click()
  await expect(page.getByRole('button', {name: /Map target: Dopamina/})).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.map-inspector')).toContainText('Aripiprazole')
  await expect(page.locator('.map-inspector')).toContainText('Cariprazine')
  await page.getByRole('button', {name: 'Lamotrigine', exact: true}).click()
  await expect(page.getByRole('button', {name: /Map target: Dopamina/})).toHaveAttribute('aria-pressed', 'false')
  await expect(page.getByRole('button', {name: 'Map drug: Lamotrigine'})).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', {name: 'Map drug: Cariprazine'}).click()
  await expect(page.locator('.molecule-card')).toContainText('PubChem CID 11154555')
  await page.screenshot({path: info.outputPath('pharmacology-map-pt.png'), fullPage: true})
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  // Switch back to EN
  await page.getByRole('button', {name: 'EN', exact: true}).click()
  await expect(page.getByRole('heading', {name: 'Interactive pharmacology map'})).toBeVisible()
})

test('lab separates trial data from screening and recovers from inconsistent reports', async ({page}, info) => {
  const screening = JSON.parse(readFileSync('../reports/screening.json', 'utf8'))
  const lakehouse = {revision: 'test-revision', bronze: 1, silver: 6, gold: 4, missing: 1}
  await page.route('**/api/evidence', route => route.fulfill({status: 503}))
  let initial = true
  await page.route('**/api/lab', route => {
    const report = initial ? {...screening, panel: 0} : screening
    initial = false
    return route.fulfill({json: {lakehouse, screening: report}})
  })
  await page.goto('/')
  await page.getByRole('button', {name:'Lab', exact:true}).click()
  await expect(page.getByRole('alert')).toContainText('complete lab report')
  await page.getByRole('button', {name:'Retry'}).click()
  await expect(page.getByText('6 trial arms')).toBeVisible()
  await expect(page.getByText('0.597')).toBeVisible()
  await expect(page.getByText('85.7%')).toBeVisible()
  await expect(page.getByText(/find 24 of 28 tagged records and miss 4/)).toBeVisible()
  await page.getByText('Record selection and data versions').click()
  await expect(page.getByText('test-revision')).toBeVisible()
  await page.screenshot({path: info.outputPath('lab.png'), fullPage:true})
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
