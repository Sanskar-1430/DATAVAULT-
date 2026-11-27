import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Request } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test('edits text, switches all modes, and downloads current sanitized TXT', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('6 matches')
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('button', { name: 'Clear document', exact: true }).click()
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
  await page.getByRole('button', { name: 'Replace document', exact: true }).click()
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
    payload.items.add(new File(['email,note,formula\r\ndemo@example.net,"a,b ""quote""\r\nnext line",=1+1\r\n'], 'synthetic.csv'))
    return payload
  })
  await page.getByRole('region', { name: 'Document workspace' }).dispatchEvent('drop', { dataTransfer: transfer })
  await transfer.dispose()
  await page.getByRole('button', { name: 'Replace document', exact: true }).click()
  const downloadButton = page.getByRole('button', { name: 'Download CSV' })
  await expect(downloadButton).toBeEnabled()
  const downloading = page.waitForEvent('download')
  await downloadButton.click()
  const download = await downloading
  expect(download.suggestedFilename()).toBe('datavault-sanitized.csv')
  expect(await readFile(await download.path(), 'utf8')).toBe('email,note,formula\r\n[REDACTED],"a,b ""quote""\r\nnext line",\'=1+1\r\n')
  expect(fileRequests).toEqual([])
})

test('keeps the synthetic marker local under production CSP and renders document markup as text', async ({ page, context, baseURL }) => {
  const requests: Request[] = []
  const sockets: string[] = []
  const consoleMessages: string[] = []
  const errors: string[] = []
  context.on('request', (request) => requests.push(request))
  page.on('websocket', (socket) => sockets.push(socket.url()))
  page.on('console', (message) => consoleMessages.push(message.text()))
  page.on('pageerror', (error) => errors.push(error.message))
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
  await page.getByRole('button', { name: 'Highlights', exact: true }).click()
  await expect(page.getByRole('region', { name: 'Original input' }).locator('mark')).toHaveText('test@example.com')
  await expect(page.locator('main img')).toHaveCount(0)
  await page.getByRole('button', { name: 'Pseudonymize' }).click()
  await expect(page.getByRole('region', { name: 'Sanitized output' }).locator('mark')).toHaveText('EMAIL_01')
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Download TXT' }).click()
  await downloading
  await page.getByRole('button', { name: 'Security audit' }).click()
  const activity = page.getByRole('region', { name: 'Activity log' })
  await expect(activity).toContainText('Exported sanitized output')
  await expect(activity).not.toContainText(marker)
  await expect(activity).not.toContainText('test@example.com')
  await expect(activity).not.toContainText('EMAIL_01')

  expect(requests.length).toBeGreaterThan(0)
  for (const request of requests) {
    if (request.url().startsWith('blob:')) continue
    const target = new URL(request.url())
    expect(target.origin).toBe(baseURL)
    expect(request.method()).toBe('GET')
    expect(request.postData()).toBeNull()
    expect(target.search).toBe('')
    expect(target.pathname).toMatch(/^\/(?:$|vault\.svg$|assets\/)/)
    for (const syntheticValue of [marker, 'test@example.com', 'EMAIL_01']) {
      expect(request.url()).not.toContain(syntheticValue)
      expect(JSON.stringify(await request.allHeaders())).not.toContain(syntheticValue)
    }
  }
  expect(sockets).toEqual([])
  expect(consoleMessages.join('\n')).not.toMatch(/datavault-test-marker-92c07|test@example\.com|EMAIL_01/)
  await page.getByLabel('Quick theme').selectOption('dark')
  expect(await context.cookies()).toEqual([])
  expect(await page.evaluate(async () => ({
    preferences: Object.entries(localStorage),
    sessionKeys: Object.keys(sessionStorage),
    databases: await indexedDB.databases(),
    caches: await caches.keys(),
    workers: (await navigator.serviceWorker.getRegistrations()).length,
  }))).toEqual({ preferences: [['datavault.theme', 'dark']], sessionKeys: [], databases: [], caches: [], workers: 0 })
  expect(errors).toEqual([])
  await expect(page.locator('html')).not.toHaveAttribute('data-csp-violation', 'yes')
  await page.reload()
  await expect(page.locator('main')).not.toContainText(marker)
  await expect(page.getByRole('region', { name: 'Original input' })).toContainText('Support ticket #DV-1048')
})

test('blocks release when every detector is off and restores export after re-enabling one', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('6 matches')
  for (const category of ['Email', 'Phone', 'IP address', 'PAN', 'Aadhaar', 'Payment card']) {
    await page.getByTitle('Filter ' + category, { exact: true }).click()
  }
  await expect(page.getByText('All detectors are disabled.', { exact: false }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Process document' })).toBeEnabled()
  await expect(page.getByRole('button', { name: 'Copy' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Download TXT' })).toBeDisabled()
  await expect(page.getByRole('region', { name: 'Sanitized output' })).not.toContainText('alex.morgan@example.com')
  await page.getByTitle('Filter Email', { exact: true }).click()
  await expect(page.getByRole('button', { name: 'Download TXT' })).toBeEnabled()
})

test('blocks stale export during scanning and handles oversized uploads, CSV errors and reset', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('6 matches')
  const fileInput = page.locator('input[type=file]')
  const download = (kind: string) => page.getByRole('button', { name: 'Download ' + kind })
  await page.route(/\/assets\/scan\.worker-.*\.js$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 400))
    await route.continue()
  })
  await page.getByRole('button', { name: 'Process document' }).click()
  await expect(page.getByRole('status')).toContainText('Scanning on this device')
  await expect(download('TXT')).toBeDisabled()
  await expect(download('TXT')).toBeEnabled()

  await fileInput.setInputFiles({ name: 'large.txt', mimeType: 'text/plain', buffer: Buffer.alloc(1024 * 1024 + 1, 'x') })
  await expect(page.getByRole('alert')).toContainText('1 MiB')
  await expect(download('TXT')).toBeDisabled()
  await fileInput.setInputFiles({ name: 'invalid.csv', mimeType: 'text/csv', buffer: Buffer.from('heading\r\n"unclosed') })
  await expect(page.getByRole('alert')).toContainText('invalid quoting')
  await expect(page.getByRole('status')).toContainText('Scan failed')
  await expect(download('CSV')).toBeDisabled()
  await page.getByRole('button', { name: 'Clear', exact: true }).click()
  await page.getByRole('button', { name: 'Clear document', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('No document loaded')
  await expect(page.getByRole('textbox', { name: 'Original text' })).toHaveValue('')
  await expect(page.getByRole('alert')).toHaveCount(0)
  await expect(download('TXT')).toBeDisabled()
})

test('masks invalid candidates from TXT and reports which local checks failed', async ({ page }) => {
  await page.goto('/')
  await page.locator('input[type=file]').setInputFiles({
    name: 'invalid-candidates.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('PAN: ABCDE1234F\nAadhaar: 0000 0000 0000\nPhone: +91 00000 00000'),
  })

  const original = page.getByRole('region', { name: 'Original input' })
  await expect(original.locator('mark')).toHaveCount(3)
  await expect(original.getByText('ABCDE1234F', { exact: true })).toHaveAttribute('title', 'PAN · format invalid')
  await expect(original.getByText('0000 0000 0000', { exact: true })).toHaveAttribute('title', 'Aadhaar · format invalid · Verhoeff failed')
  await expect(original.getByText('+91 00000 00000', { exact: true })).toHaveAttribute('title', 'Phone · format valid · numbering plan invalid')
  await expect(page.getByRole('region', { name: 'Sanitized output' }).locator('mark')).toHaveText(Array(3).fill('[REDACTED]'))

  for (const label of ['PAN', 'Aadhaar', 'Phone']) {
    await expect(page.getByTitle('Filter ' + label, { exact: true })).toContainText('1 invalid')
  }
})

test('works at mobile width with keyboard focus and no automated WCAG A/AA violations', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('status')).toContainText('6 matches')
  await page.keyboard.press('Tab')
  const skipLink = page.getByRole('link', { name: 'Skip to content' })
  await expect(skipLink).toBeFocused()
  await expect(skipLink).toHaveCSS('outline-style', 'solid')
  await expect(page.getByRole('button', { name: 'Load sample' })).toHaveCSS('transition-duration', '0s')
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
