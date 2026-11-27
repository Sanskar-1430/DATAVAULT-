import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('edits text, switches all modes, and downloads current sanitized TXT', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('6 matches')
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  const input = page.getByRole('textbox', { name: 'Original text' })
  const output = page.getByRole('region', { name: 'Sanitized output' }).locator('pre')
  await input.fill('a@example.com a@example.com 4111 1111 1111 1111')
  await expect(output).toHaveText('[REDACTED] [REDACTED] [REDACTED]')
  await page.getByRole('button', { name: 'Partial mask' }).click()
  await expect(output).toContainText('•••• •••• •••• 1111')
  await page.getByRole('button', { name: 'Pseudonymize' }).click()
  await expect(output).toHaveText('EMAIL_01 EMAIL_01 CARD_01')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download TXT' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('datavault-sanitized.txt')
  expect(await readFile(await download.path(), 'utf8')).toBe('EMAIL_01 EMAIL_01 CARD_01')
  await page.getByRole('button', { name: 'Security audit' }).click()
  await expect(page.getByRole('region', { name: 'Activity log' })).toContainText('Exported sanitized output')
  await expect(page.locator('main')).not.toContainText('a@example.com')
  await page.getByRole('button', { name: 'Sanitizer', exact: true }).click()
  await page.getByRole('button', { name: 'Load sample' }).click()
  await expect(page.getByRole('status')).toContainText('6 matches')
})

test('uses the file chooser for TXT and accepts a CSV drop with formula protection', async ({ page, context, baseURL }) => {
  const fileRequests: string[] = []
  context.on('request', (request) => {
    const target = new URL(request.url())
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return
    if (target.origin !== baseURL || target.search || request.method() !== 'GET' || request.postData()
        || (target.pathname !== '/' && target.pathname !== '/vault.svg' && !target.pathname.startsWith('/assets/'))) {
      fileRequests.push(target.pathname)
    }
  })
  await page.goto('/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: 'Upload file' }).click()
  await (await chooser).setFiles({ name: 'synthetic.txt', mimeType: 'text/plain', buffer: Buffer.from('Test: b@example.org') })
  await expect(page.getByRole('region', { name: 'Sanitized output' })).toContainText('Test: [REDACTED]')

  const transfer = await page.evaluateHandle(() => {
    const payload = new DataTransfer()
    payload.items.add(new File(['email,note,formula\r\ndemo@example.net,"a,b",=1+1\r\n'], 'synthetic.csv'))
    return payload
  })
  await page.getByRole('region', { name: 'Document workspace' }).dispatchEvent('drop', { dataTransfer: transfer })
  await transfer.dispose()
  const downloadButton = page.getByRole('button', { name: 'Download CSV' })
  await expect(downloadButton).toBeEnabled()
  const downloading = page.waitForEvent('download')
  await downloadButton.click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('datavault-sanitized.csv')
  expect(await readFile(await download.path(), 'utf8')).toBe('email,note,formula\r\n[REDACTED],"a,b",\'=1+1\r\n')
  expect(fileRequests).toEqual([])
})

test('keeps the synthetic marker local under production CSP and renders document markup as text', async ({ page, context, baseURL }) => {
  const requests: { url: string; data: string | null; method: string }[] = []
  const errors: string[] = []
  context.on('request', (request) => requests.push({ url: request.url(), data: request.postData(), method: request.method() }))
  page.on('pageerror', (error) => errors.push(error.name))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', () => {
      document.documentElement.dataset.cspViolation = 'yes'
    })
  })
  const response = await page.goto('/')
  expect(response?.headers()['content-security-policy']).toContain("connect-src 'none'")
  await page.getByRole('button', { name: 'Edit', exact: true }).click()
  const marker = 'datavault-test-marker-92c07'
  await page.getByRole('textbox', { name: 'Original text' }).fill(marker + ' <img src="/unexpected-test-image"> test@example.com')
  await expect(page.getByRole('region', { name: 'Sanitized output' })).toContainText('<img src="/unexpected-test-image"> [REDACTED]')
  await page.getByRole('button', { name: 'Highlights' }).click()
  await expect(page.getByRole('region', { name: 'Original input' }).locator('mark')).toHaveText('test@example.com')
  await expect(page.locator('main img')).toHaveCount(0)
  expect(requests.length).toBeGreaterThan(0)
  expect(requests.every(({ url, data, method }) => {
    const target = new URL(url)
    return target.origin === baseURL && method === 'GET' && data === null
      && (target.pathname === '/' || target.pathname === '/vault.svg' || target.pathname.startsWith('/assets/'))
      && !url.includes(marker)
  })).toBe(true)
  expect(await page.evaluate(async () => [localStorage.length, sessionStorage.length, (await indexedDB.databases()).length])).toEqual([0, 0, 0])
  expect(errors).toEqual([])
  await expect(page.locator('html')).not.toHaveAttribute('data-csp-violation', 'yes')
  await page.reload()
  await expect(page.locator('main')).not.toContainText(marker)
})

test('works at mobile width with keyboard focus and no automated WCAG A/AA violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('6 matches')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main')).toBeFocused()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  const audit = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(audit.violations.map(({ id, nodes }) => ({ id, elements: nodes.map((node) => node.target) }))).toEqual([])
  await page.getByRole('button', { name: 'Detection settings' }).click()
  await page.getByRole('switch', { name: 'Detect Email' }).uncheck()
  await page.getByRole('button', { name: 'Dashboard', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible()
  await page.getByRole('button', { name: 'Open workspace' }).click()
  await expect(page.getByRole('status')).toContainText('4 matches')
  await expect(page.getByRole('region', { name: 'Sanitized output' })).toContainText('alex.morgan@example.com')
  await page.getByRole('button', { name: 'Infrastructure' }).click()
  await expect(page.getByText('Local preview', { exact: true })).toBeVisible()
})

test('serves health and rejects write methods and missing routes', async ({ request }) => {
  const health = await request.get('/healthz')
  expect(health.ok()).toBe(true)
  expect(await health.text()).toBe('ok\n')
  expect((await request.post('/')).status()).toBe(405)
  expect((await request.get('/not-a-route')).status()).toBe(404)
})
