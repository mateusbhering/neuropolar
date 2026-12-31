import { expect, test, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

const source = JSON.parse(readFileSync('../data/curated/passages.json','utf8'))['24170180']
const study = JSON.parse(readFileSync('../data/curated/phases.json','utf8')).studies.find(
  (s:{pmid:string})=>s.pmid === '24170180')
const finding = {
  phase:study.phase, topic:'madrs', pmid:study.pmid, doi:study.doi, label:study.label + ' (2014)',
  duration:study.duration, population:study.population, statement:study.result,
  limitation:study.limitations, results_sha256:source.results_sha256, excerpt:source.excerpts.madrs,
}
const success = {status:'evidence',findings:[finding],missing_pmids:[]}
async function start(page:Page) {
  await page.route('**/api/evidence', route => route.fulfill({status:503}))
  await page.route('**/api/search', route => route.fulfill({json:{total:1,items:[study],status:'matched'}}))
  await page.route('**/api/registry', route => route.fulfill({status:503}))
  await page.goto('/')
  await page.getByRole('button',{name:'Evidence',exact:true}).click()
  await page.getByRole('button',{name:'Research assistant'}).click()
}

test('cite a result, inspect its excerpt and open the study',async({page},info)=>{
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}))
  await page.route('**/api/ask',route=>{
    expect(route.request().method()).toBe('POST')
    expect(route.request().postDataJSON()).toEqual({phase:'all',question:'How did MADRS scores change with lurasidone?'})
    return route.fulfill({json:success})
  })
  await start(page)
  await page.getByRole('button',{name:/How did MADRS/}).click()
  await expect(page.getByText(study.result)).toBeVisible()
  await expect(page.locator('blockquote')).toContainText(finding.excerpt.text)
  await expect(page.getByRole('link',{name:/PMID 24170180/})).toHaveAttribute('href','https://pubmed.ncbi.nlm.nih.gov/24170180/#abstract')
  await page.getByText('Check source location').click()
  await expect(page.getByText(source.results_sha256)).toBeVisible()
  await page.getByRole('button',{name:'Copy with citation'}).click()
  await expect(page.locator('textarea[readonly]')).toHaveValue(/24170180.*\nhttps:\/\/doi.org\//)
  await page.getByRole('button',{name:'Use light mode'}).click()
  await page.screenshot({path:info.outputPath('excerpt-light.png'),fullPage:true})
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
  await page.getByRole('button',{name:'View in library'}).click()
  await expect(page.getByRole('searchbox')).toHaveValue('24170180')
  await expect(page.getByText(study.title)).toBeVisible()
})

test('remove stale findings and reject invalid citations before retry',async({page})=>{
  const payloads = [
    success,
    {...success, findings:[{...finding,excerpt:null}]},
    {...success, findings:[{...finding,phase:'mania'}]},
    {...success, findings:[{...finding,pmid:'none'}]},
    {...success, status:'no_evidence'},
    {status:'out_of_scope',findings:[],missing_pmids:[]},
    {status:'missing',findings:[],missing_pmids:['15669897']},
    success,
  ]
  await page.route('**/api/ask',route=>route.fulfill({json:payloads.shift()}))
  await start(page)
  const input = page.getByLabel('Research question')
  await input.fill('madrs')
  await input.press('Enter')
  await expect(page.locator('blockquote')).toBeVisible()
  await page.getByLabel('Research phase').selectOption('depression')
  await expect(page.locator('blockquote')).toHaveCount(0)
  for(let i=0;i<4;i++) {
    await input.fill('madrs ' + ' '.repeat(i))
    await input.press('Enter')
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.getByText(study.result)).toHaveCount(0)
  }
  await input.fill('What should I take?')
  await input.press('Enter')
  await expect(page.getByText(/cannot recommend/)).toBeVisible()
  await page.getByLabel('Research phase').selectOption('all')
  await input.fill('Bowden lithium')
  await input.press('Enter')
  await expect(page.getByRole('link',{name:/Bowden/})).toBeVisible()
  await input.fill('madrs')
  await input.press('Enter')
  await expect(page.locator('blockquote')).toBeVisible()
  await input.fill('different question')
  await expect(page.locator('blockquote')).toHaveCount(0)
})
