import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'

const data = JSON.parse(readFileSync('../data/curated/evidence.json', 'utf8'))
const report = JSON.parse(readFileSync('../reports/contrasts.json', 'utf8'))

test('load comparisons on demand and keep each drug with its own placebo', async ({page}, info) => {
  await page.route('**/api/evidence', route => route.fulfill({ json:data }))
  let calls = 0
  await page.route('**/api/statistics', route => {
    calls++
    return route.fulfill({json:report})
  })
  await page.goto('/')
  const open = page.getByText('Compare with placebo')
  await expect(open).toBeVisible()
  expect(calls).toBe(0)
  await open.click()
  const keck = page.getByRole('table', { name:/Placebo comparisons for Keck/ })
  await expect(keck).toContainText('+12.4')
  await expect(keck).toContainText('1.331')
  await expect(keck).toContainText('1.360')
  await expect(keck).toContainText('-3.0')
  await expect(keck).toContainText('-3.6')
  await expect(keck).not.toContainText('Quetiapine')
  await page.screenshot({path:info.outputPath('contrasts.png'),fullPage:true})
  await page.getByRole('button',{name:/Bowden et al\. \(2005\)/}).click()
  const bowden = page.getByRole('table', { name:/Placebo comparisons for Bowden/ })
  await expect(bowden).toContainText('+25.9')
  await expect(bowden).toContainText('-7.9')
  await expect(bowden).toContainText('1.945')
  await expect(bowden.getByText('No data')).toHaveCount(3)
  await expect(bowden).not.toContainText('1.331')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await open.click()
  await expect(bowden).toHaveCount(0)
})

test('reject missing or mismatched contrasts and preserve the chart while retrying', async ({page}) => {
  await page.route('**/api/evidence', route => route.fulfill({json:data}))
  const cases = [null, {day:84}, {pmid:'15669897'}, {placebo_response_pct:27.4}, {response_ratio:99}]
  await page.route('**/api/statistics', route => {
    if (!cases.length) return route.fulfill({json:report})
    const invalid=cases.shift()
    if(!invalid) return route.fulfill({status:503})
    const rows=report.contrasts.map((row:{pmid:string}) => row.pmid==='18835043' ? {...row,...invalid} : row)
    return route.fulfill({json:{...report,contrasts:rows}})
  })
  await page.goto('/')
  await page.getByText('Compare with placebo').click()
  for(let i=0;i<5;i++) {
    await expect(page.getByRole('alert')).toContainText('Unable to verify comparisons')
    await expect(page.getByRole('table')).toContainText('46.8%')
    await page.getByRole('button',{name:'Retry'}).click()
  }
  await expect(page.getByRole('table',{name:/Placebo comparisons/})).toContainText('1.331')
})
