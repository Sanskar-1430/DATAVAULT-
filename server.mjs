import { createServer } from 'node:http'
import { readdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'

const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || 8080)
const assets = new Map()
const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
}
const securityHeaders = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; worker-src 'self'; connect-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; object-src 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Strict-Transport-Security': 'max-age=31536000',
}

const builtFiles = new URL('./dist/', import.meta.url)
const hashedAssets = readdirSync(new URL('assets/', builtFiles), { withFileTypes: true })
  .filter((file) => file.isFile() && /^[\w.-]+\.(?:js|css)$/.test(file.name))
  .map((file) => 'assets/' + file.name)
for (const path of ['index.html', 'vault.svg', ...hashedAssets]) {
  let body = readFileSync(new URL(path, builtFiles))
  if (path === 'index.html' && process.env.K_SERVICE) {
    body = Buffer.from(body.toString('utf8').replace('content="local-preview"', 'content="cloud-run"'))
  }
  assets.set('/' + path, { type: mimeTypes[extname(path)], body, immutable: path.startsWith('assets/') })
}
assets.set('/', assets.get('/index.html'))
assets.set('/healthz', { type: 'text/plain; charset=utf-8', body: Buffer.from('ok\n'), immutable: false })

const server = createServer((request, response) => {
  const method = request.method
  const write = (status, type, body, headers = {}) => {
    response.writeHead(status, { ...securityHeaders, 'Content-Type': type, 'Content-Length': body.length, 'Cache-Control': 'no-store', ...headers })
    response.end(method === 'HEAD' ? undefined : body)
  }
  if (method !== 'GET' && method !== 'HEAD') {
    write(405, 'text/plain; charset=utf-8', Buffer.from('Method not allowed\n'), { Allow: 'GET, HEAD', Connection: 'close' })
    return
  }
  const resource = assets.get(request.url)
  if (!resource) {
    write(404, 'text/plain; charset=utf-8', Buffer.from('Not found\n'))
    return
  }
  write(200, resource.type, resource.body, resource.immutable ? { 'Cache-Control': 'public, max-age=31536000, immutable' } : {})
})

server.listen(port, host, () => console.info('DataVault static server listening on port ' + port))
process.on('SIGTERM', () => server.close())
