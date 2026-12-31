import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import type { Study } from '../src/evidence'

const mania = JSON.parse(readFileSync('../data/curated/evidence.json', 'utf8')).studies as Study[]
const phases = JSON.parse(readFileSync('../data/curated/phases.json', 'utf8')).studies
const items = [
  ...mania.map(s => ({
    ...s, phase: 'mania', duration: s.day + ' days', result: s.outcome,
    drugs: s.arms.filter(arm => arm.drug !== 'Placebo').map(arm => arm.drug),
    limitations: s.notes, locator: 'PubMed abstract · Methods and Results',
  })), ...phases,
]
const records = {status: 'browse', items, total: items.length}
const one = items.find(row => row.pmid === '20122369')

test('browse phase groups, filter, search and cite a paper', async ({page}, info) => {
  await page.addInitScript(() => {
    let text = ''
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => { text = value }, readText: async () => text }
    })
  })
  await page.route('**/api/evidence', route => route.fulfill({json: {studies: mania}}))
  const requests: unknown[] = []
  await page.route('**/api/search', route => {
    expect(route.request().method()).toBe('POST')
    const {query, phase} = route.request().postDataJSON()
    requests.push({query, phase})
    const rows = items.filter(row => (phase === 'all' || row.phase === phase) && (!query || row.pmid === query))
    return route.fulfill({json: {status: query ? 'matched' : 'browse', items: rows, total: rows.length}})
  })
  await page.goto('/')
  await page.getByRole('button', {name:'Sources'}).click()
  await page.getByRole('button', {name:'Browse sources for all phases'}).click()
  await expect(page.getByRole('heading', {name:'Acute mania'})).toBeVisible()
  await expect(page.getByRole('heading', {name:'Bipolar depression'})).toBeVisible()
  await expect(page.getByRole('heading', {name:'Maintenance'})).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({path: info.outputPath('library.png'), fullPage:true})
  await page.getByLabel('Treatment phase').selectOption('depression')
  await expect(page.getByRole('heading', {name:'Maintenance'})).toHaveCount(0)
  await page.getByRole('searchbox').fill(' 20122369 ')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByText(/1 study found/)).toBeVisible()
  expect(requests).toEqual([
    {query:'', phase:'all'}, {query:'', phase:'depression'}, {query:'20122369', phase:'depression'},
  ])
  await page.getByText(one.title).click()
  await expect(page.getByText(one.result)).toBeVisible()
  await expect(page.getByText(one.limitations)).toBeVisible()
  await expect(page.getByText(one.locator)).toBeVisible()
  await expect(page.getByRole('link',{name:/PubMed/})).toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/20122369/')
  await expect(page.getByRole('link',{name:'Article via DOI'})).toHaveAttribute('href', 'https://doi.org/' + one.doi)
  await page.getByRole('button',{name:'Copy citation'}).click()
  await expect(page.getByText('Citation copied.')).toBeVisible()
  expect(await page.evaluate(()=>navigator.clipboard.readText())).toContain(one.doi)
  await page.getByRole('button', {name:'Use light mode'}).click()
  await page.screenshot({path: info.outputPath('study-light.png'), fullPage:true})
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.getByRole('button',{name:'Clear filters'}).click()
  await expect(page.getByRole('heading',{name:'Maintenance'})).toBeVisible()
  await expect(page.getByRole('searchbox')).toHaveValue('')
  await expect(page.getByLabel('Treatment phase')).toHaveValue('all')
})

test('recover from incomplete records, empty and out-of-scope queries, and blocked clipboard', async ({page}) => {
  await page.addInitScript(() => Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await page.route('**/api/evidence', route => route.fulfill({status:503}))
  const responses = [
    {status:503},
    {json:{...records,items:[{...one,pmid:'fake'}],total:1}},
    {json:records},
    {json:{status:'no_match',items:[],total:0}},
    {json:{status:'out_of_scope',items:[],total:0}},
    {json:records},
  ]
  await page.route('**/api/search', route=>route.fulfill(responses.shift()!))
  await page.goto('/')
  await page.getByRole('button', {name:'Evidence'}).click()
  for(let i=0;i<2;i++) {
    await expect(page.getByRole('alert')).toContainText('Unable to verify')
    await page.getByRole('button', {name:'Retry'}).click()
  }
  await expect(page.getByText(one.title)).toBeVisible()
  await page.getByRole('searchbox').fill('unknown')
  await page.getByRole('button',{name:'Search',exact:true}).click()
  await expect(page.getByText('No matching studies')).toBeVisible()
  await page.getByRole('searchbox').fill('what should I take?')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByText('Outside the scope of this library')).toBeVisible()
  await page.getByRole('button', {name:'Browse all studies'}).click()
  await page.getByText(one.title).click()
  await page.getByRole('button',{name:'Copy citation'}).click()
  await expect(page.getByRole('textbox')).toHaveValue(new RegExp(one.pmid))
})

test('keep safety notes with the cited publication and link the correction', async ({page}) => {
  await page.route('**/api/evidence', route => route.fulfill({json:{studies:mania}}))
  await page.route('**/api/search', route => route.fulfill({json:records}))
  await page.goto('/')
  await page.getByRole('button', {name:'Evidence', exact:true}).click()
  await expect(page.locator('.publication')).toHaveCount(12)
  for (const paper of await page.locator('.publication').all()) {
    await paper.locator('summary').click()
    await expect(paper.getByText('Selected safety findings')).toBeVisible()
    const pubmed = await paper.getByRole('link', {name:/PubMed/}).getAttribute('href')
    if (pubmed?.includes('22054050')) {
      await expect(paper.getByRole('link', {name:'2014 correction'})).toHaveAttribute('href',
        'https://www.psychiatrist.com/PublishingImages/v75n0319.pdf#page=1')
      await expect(paper.getByText(/randomized safety total/)).toBeVisible()
    } else {
      await expect(paper.getByRole('link', {name:'Abstract · Results'})).toHaveAttribute('href', pubmed + '#abstract')
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

const registry = JSON.parse(readFileSync('../data/curated/registry.json', 'utf8'))

test('keep direct, indirect and unresolved trial registrations distinct', async ({page}) => {
  await page.route('**/api/evidence', route => route.fulfill({json:{studies:mania}}))
  await page.route('**/api/search', route => route.fulfill({json: records}))
  await page.route('**/api/registry', route => route.fulfill({json: registry}))
  await page.goto('/')
  await page.getByRole('button', {name:'Evidence', exact:true}).click()
  await expect(page.locator('.publication')).toHaveCount(12)
  for (const paper of await page.locator('.publication').all()) await paper.locator('summary').click()
  await expect(page.getByText('Direct identifier match')).toHaveCount(6)
  await expect(page.getByText('Indirect link')).toHaveCount(1)
  await expect(page.getByText(/No NCT confirmed/)).toHaveCount(5)
  await expect(page.getByText(/difference remains unresolved/)).toHaveCount(6)
  await expect(page.getByText(/primary analysis included 485 participants/)).toBeVisible()
  await expect(page.getByText(/primary analysis included 571 participants/)).toBeVisible()
  await expect(page.getByRole('link', {name:'Posted results'}).first()).toHaveAttribute('href',
    'https://clinicaltrials.gov/study/NCT00868699?tab=results')
  await expect(page.getByRole('link', {name:/Cross-reference/})).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})

test('withhold a mislinked registration and keep the original article accessible', async ({page}) => {
  const bad = structuredClone(registry)
  bad.publications[one.pmid] = bad.publications['24170180']
  await page.route('**/api/evidence', route => route.fulfill({json:{studies:mania}}))
  await page.route('**/api/registry', route => route.fulfill({json: bad}))
  await page.route('**/api/search', route => route.fulfill({json: records}))
  await page.goto('/')
  await page.getByRole('button', {name:'Evidence', exact:true}).click()
  await page.getByText(one.title).click()
  await expect(page.getByText(/Registry verification unavailable/)).toBeVisible()
  await expect(page.getByRole('link', {name:/NCT/})).toHaveCount(0)
  await expect(page.getByRole('link', {name:/PubMed/})).toBeVisible()
})
