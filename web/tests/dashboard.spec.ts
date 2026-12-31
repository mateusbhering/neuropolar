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
  for (const name of ['Lithium', 'Aripiprazole', 'Quetiapine', 'Lamotrigine', 'Lurasidone']) {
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
  expect(urls.size).toBe(11)
  await page.getByRole('button', {name:'Trial explorer'}).click()
  await expect(page.getByRole('table')).toBeVisible()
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
