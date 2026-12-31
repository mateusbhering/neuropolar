import { expect, test } from '@playwright/test'

// Exercise the compiled application and the real API together, without route fixtures.
test('trace published results through the running local dashboard', async ({page}, info) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url())
  })
  const click = (name: string) => page.getByRole('button', {name, exact:true}).click()
  async function checkLayout(name: string) {
    await page.evaluate(() => document.fonts.ready.then(() => true))
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name).toBe(true)
    await expect(page.getByRole('alert')).toHaveCount(0)
    await page.screenshot({path:info.outputPath(name + '.png'), fullPage:true})
  }
  await page.goto('/')
  await expect(page.getByRole('table')).toContainText('46.8%')
  await page.getByText('Compare with placebo').click()
  await expect(page.getByRole('table', {name:/Placebo comparisons for Keck/})).toContainText('1.331')
  await checkLayout('explorer')
  await page.getByRole('button', {name:/Bowden/}).click()
  const otherTrial = page.getByRole('table', {name:/Placebo comparisons for Bowden/})
  await expect(otherTrial.getByText('No data')).toHaveCount(3)
  await click('Evidence')
  await expect(page.locator('.publication')).toHaveCount(6)
  await page.getByLabel('Treatment phase').selectOption('maintenance')
  await page.getByRole('searchbox').fill('lítio')
  await page.getByRole('searchbox').press('Enter')
  await expect(page.getByText(/2 studies found/)).toBeVisible()
  const papers = page.locator('.publication')
  await expect(papers).toHaveCount(2)
  for (const paper of await papers.all()) await paper.locator('summary').click()
  for (const id of ['14628976', '22054050']) {
    await expect(page.getByRole('link', {name:new RegExp(id)}))
      .toHaveAttribute('href', 'https://pubmed.ncbi.nlm.nih.gov/' + id + '/')
  }
  await expect(page.getByText('Selected safety findings')).toHaveCount(2)
  await expect(page.getByRole('link', {name:'2014 correction'})).toBeVisible()
  await checkLayout('maintenance')
  await click('Mechanisms')
  for (const name of ['Lamotrigine', 'Lurasidone']) {
    await click(name)
    await expect(page.getByRole('heading', {name:'Human trial'})).toBeVisible()
    await checkLayout(name)
  }
  await click('Sources')
  await expect(page.getByRole('link')).toHaveCount(2)
  await checkLayout('sources')
  await click('Methods')
  await expect(page.getByRole('heading', {name:'Reading the evidence'})).toBeVisible()
  await checkLayout('methods')
  await click('Lab')
  await expect(page.getByText('6 trial arms')).toBeVisible()
  await checkLayout('lab')
  expect(errors).toEqual([])
})
