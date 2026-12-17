import path from 'node:path'
import base from '../../../e2e/playwright.config'

export default {
  ...base,
  testDir: __dirname,
  outputDir: path.join(__dirname, '../../../node_modules/.kit-results'),
  webServer: {
    command: 'npm run build && npm run preview',
    cwd: path.join(__dirname, '..'),
    port: 4173,
    reuseExistingServer: false,
  },
}
