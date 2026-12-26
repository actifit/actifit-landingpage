/**
 * A request URL that Node's url.parse() cannot read gets a 400 before connect parses it.
 */
import fs from 'fs'
import http from 'http'
import net from 'net'
import path from 'path'
import connect from 'connect'
import { guardConnectApp, isReadableUrl } from '../../../api/malformed-url-guard'

// url.parse() throws on these: a bad percent-escape (URIError) on every Node version, a
// bad host (TypeError) from Node 18 on (Node 16 reads it). A raw '#' in the query reaches
// the site through a proxy unchanged, and url.parse() reads a backslash as a slash.
const BAD_ESCAPE = ['//%zz@b/x#y', '//%ff@b/x?q=#z', '/\\%ff@b/x?q=#z']
const BAD_HOST = ['//a@[::1/x#y', '//a@[::1/x?q=#z', '/\\a@[::1/x?q=#z']
const MALFORMED = [...BAD_ESCAPE, ...BAD_HOST]
const throwsHere = (u) => { try { require('url').parse(u); return false } catch (e) { return true } }

// a raw request, so the target reaches the server exactly as written
const rawGet = (port, target) => new Promise((resolve, reject) => {
  const socket = net.connect(port, '127.0.0.1', () => {
    socket.write(Buffer.concat([Buffer.from('GET '), Buffer.from(target, 'utf8'),
      Buffer.from(' HTTP/1.1\r\nHost: localhost\r\nConnection: close\r\n\r\n')]))
  })
  let data = ''
  socket.on('data', (c) => { data += c })
  socket.on('end', () => resolve(Number((data.match(/^HTTP\/1\.1 (\d{3})/) || [])[1]) || null))
  socket.on('error', reject)
})

describe('api/malformed-url-guard', () => {
  let server, port
  beforeAll(async () => {
    const app = connect()
    app.use((req, res) => { res.statusCode = 200; res.end('ok') })
    guardConnectApp(app)
    server = http.createServer(app)
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
    port = server.address().port
  })
  afterAll(() => new Promise((resolve) => server.close(resolve)))

  it.each(BAD_ESCAPE)('a bad escape is unreadable on every Node version: %s', (url) => {
    expect(isReadableUrl({ url })).toBe(false)
  })

  it.each(MALFORMED)('answers 400 to %s wherever this Node cannot read it, and keeps serving', async (target) => {
    expect(isReadableUrl({ url: target })).toBe(!throwsHere(target))
    const status = await rawGet(port, target)
    if (throwsHere(target)) expect(status).toBe(400)
    else expect(status).toEqual(expect.any(Number)) // Node 16 reads a bad host: passed on
    expect(await rawGet(port, '/still-up')).toBe(200)
  })

  // Node 22's HTTP parser refuses a raw non-breaking space itself; Node 16 passes it on
  it.each(['/x?q=\u00a0#z', '/x?q=\ufeff#z', '//%ff@b/x?q=\u00a0z'])('a raw non-breaking space or BOM in the query gets an answer, not a crash: %j', async (target) => {
    expect(await rawGet(port, target)).toEqual(expect.any(Number))
    expect(await rawGet(port, '/still-up')).toBe(200)
  })

  it('a raw non-breaking space next to a bad escape is unreadable, so it gets a 400 wherever it arrives', () => {
    expect(isReadableUrl({ url: '//%ff@b/x?q=\u00a0z' })).toBe(false)
  })

  it('passes a normal request through, query string included', async () => {
    expect(await rawGet(port, '/referrals?lang=ar')).toBe(200)
    expect(await rawGet(port, '/login?next=https://actifit.io//wallet')).toBe(200)
    expect(isReadableUrl({ url: '/@user/permlink?x=1' })).toBe(true)
  })

  it('is installed on the Nuxt server before it listens', () => {
    const config = fs.readFileSync(path.resolve(__dirname, '../../../nuxt.config.js'), 'utf8')
    expect(config).toMatch(/'render:setupMiddleware':\s*\(app\)\s*=>\s*require\('\.\/api\/malformed-url-guard'\)\.guardConnectApp\(app\)/)
  })
})

describe('api/proxy with a malformed URL', () => {
  const call = (proxy, url) => new Promise((resolve) => {
    const req = { method: 'GET', url, headers: {}, socket: { remoteAddress: '10.0.0.1' }, on () {}, destroy () {} }
    const res = {
      statusCode: 200,
      setHeader () {},
      end (b) { resolve({ status: this.statusCode, body: b && JSON.parse(b) }) },
    }
    proxy(req, res, () => {})
  })

  let proxy
  beforeAll(() => {
    jest.isolateModules(() => {
      jest.doMock('axios', () => ({ create: () => ({ post: jest.fn(), get: jest.fn(), interceptors: { request: { use () {} }, response: { use () {} } } }) }))
      proxy = require('../../../api/proxy.js')
    })
  })
  afterAll(() => jest.dontMock('axios'))

  it.each(['//%zz@b/x', '//a@[::1/x'])('answers 400 to %s wherever this Node cannot read it', async (url) => {
    const r = await call(proxy, url)
    if (throwsHere(url)) expect(r).toEqual({ status: 400, body: { error: 'Bad request' } })
    else expect(r.status).not.toBe(400) // Node 16 reads a bad host: handled as before
  })
})
