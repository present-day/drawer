import path from 'node:path'
import base from '../../../e2e/playwright.config'

const port = 4173

export default {
  ...base,
  use: { ...base.use, baseURL: `http://127.0.0.1:${port}` },
  testDir: __dirname,
  outputDir: path.join(__dirname, '../../../node_modules/.kit-results'),
  webServer: {
    command: 'npm run build && npm run preview',
    cwd: path.join(__dirname, '..'),
    port,
    reuseExistingServer: false,
  },
}
