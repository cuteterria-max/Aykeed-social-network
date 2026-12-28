import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'https://localhost/',
  pretendToBeVisual: true,
})
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.localStorage = dom.window.localStorage
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
dom.window.scrollTo = () => {}

// Simulate a signed-in NEW user's server responses:
// - dating_profiles -> no row (new user)
// - dating_matches  -> no rows (new user)
// - RPC discovery/distances -> empty
const realFetch = globalThis.fetch
globalThis.fetch = async (url, init) => {
  const u = String(url)
  if (u.includes('/rest/v1/dating_profiles')) {
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  if (u.includes('/rest/v1/dating_matches')) {
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  if (u.includes('/rest/v1/rpc/')) {
    return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
  }
  return realFetch(url, init)
}

// The user's browser state: previously used the app, stale keys present
localStorage.setItem('datingActiveMatchId', 'stale-id-from-old-session')
localStorage.setItem('datingView', 'settings')
localStorage.setItem('datingOpen', '1')

const origError = console.error
const errors = []
console.error = (...args) => { errors.push(args.map(String).join(' ')); origError('CONSOLE.ERROR:', ...args) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { DatingScreen } = await import('../src/screens/dating.tsx')

const MY_ID = '99999999-9999-9999-9999-999999999999'
const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => { errors.push('RECOVERABLE: ' + (err?.message || err)); origError('RECOVERABLE:', err) },
})
root.render(React.createElement(DatingScreen, { myId: MY_ID, onBack: () => {}, notification: null }))
await new Promise((r) => setTimeout(r, 2500))

let html = document.getElementById('root').innerHTML
const screenOf = (h) => {
  if (h.includes('Welcome to NEIGBOR Dating')) return 'WELCOME'
  if (h.includes('Dating settings')) return 'SETTINGS'
  if (h.includes('mutual likes')) return 'MATCHES'
  if (h.includes('First name')) return 'PROFILE-FORM'
  if (h.includes('Loading dating')) return 'LOADING'
  return 'UNKNOWN'
}
console.log('STEP1 initial screen:', screenOf(html))

// Press Back from wrong screen (user did this) -> then click Create
const backBtn = document.querySelector('header button')
if (backBtn) { backBtn.click(); await new Promise((r) => setTimeout(r, 500)) }
html = document.getElementById('root').innerHTML
console.log('STEP2 after Back:', screenOf(html))

const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Create dating profile'))
if (!btn) { console.log('STEP3 FAIL: create button missing. HTML:', html.slice(0, 400)); process.exit(1) }
btn.click()
await new Promise((r) => setTimeout(r, 800))

html = document.getElementById('root').innerHTML
console.log('STEP3 after Create click:', screenOf(html), '| html length:', html.length)
if (!html.includes('First name')) console.log('BLANK/WRONG SCREEN HTML:', html.slice(0, 600))

console.log(errors.length ? 'RUNTIME ERRORS:\n' + errors.join('\n').slice(0, 2000) : 'NO RUNTIME ERRORS')
process.exit(0)
