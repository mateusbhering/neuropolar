import { defineConfig } from '@playwright/test'
import config from './playwright.config'

const port = Number(process.env.NEUROPOLAR_PORT || 8000)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid NEUROPOLAR_PORT')

export default defineConfig({
  testDir: './live',
  projects: config.projects,
  use: { ...config.use, baseURL: 'http://127.0.0.1:' + port },
})
