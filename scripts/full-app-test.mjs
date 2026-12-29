import { JSDOM } from 'jsdom'
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://localhost/', pretendToBeVisual: true })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.localStorage = dom.window.localStorage
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
dom.window.scrollTo = () => {}

// Fabricate a signed-in session exactly as supabase-js persists it
const MY_ID = '77777777-7777-7777-7777-777777777777'
const fakeJwt = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' + btoa(JSON.stringify({ sub: MY_ID, role: 'authenticated', exp: Math.floor(Date.now()/1000) + 3600 })) + '.sig'
localStorage.setItem('sb-yjlnwspnalcztxvfvoke-auth-token', JSON.stringify({
  access_token: fakeJwt, refresh_token: 'fake', token_type: 'bearer',
  expires_at: Math.floor(Date.now()/1000) + 3600,
  user: { id: MY_ID, email: 'test@example.com', aud: 'authenticated', created_at: new Date().toISOString(), app_metadata: {}, user_metadata: {} },
}))

const origError = console.error
const errors = []
console.error = (...args) => { const s = args.map(String).join(' ').slice(0, 400); errors.push(s); origError('CONSOLE.ERROR:', s) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { default: App } = await import('../src/App.tsx')

const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => { errors.push('RECOVERABLE: ' + (err?.message || err)); origError('RECOVERABLE:', err) },
})
root.render(React.createElement(React.StrictMode, null, React.createElement(App)))
await new Promise((r) => setTimeout(r, 5000))

let html = document.getElementById('root').innerHTML
console.log('STEP0 app mounted:', html.length > 100 ? 'yes (' + html.length + ' chars)' : 'EMPTY')
// Navigate: click Explore in bottom nav
const exploreBtn = Array.from(document.querySelectorAll('nav.bottom-nav button')).find((b) => b.textContent.includes('Explore'))
if (!exploreBtn) { console.log('FAIL: no Explore nav button. HTML:', html.slice(0, 300)); process.exit(1) }
exploreBtn.click()
await new Promise((r) => setTimeout(r, 2500))

html = document.getElementById('root').innerHTML
const datingEntry = html.includes('dating-entry') || html.includes('Meet people near you')
console.log('STEP1 explore+dating entry:', datingEntry ? 'ok' : 'missing')

// Click Dating entry
const datingBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Meet people near you'))
if (!datingBtn) { console.log('FAIL: dating entry missing'); process.exit(1) }
datingBtn.click()
await new Promise((r) => setTimeout(r, 3500))

html = document.getElementById('root').innerHTML
console.log('STEP2 dating screen:', html.includes('Welcome to NEIGBOR Dating') ? 'WELCOME ok' : html.slice(0, 250))

const createBtn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Create dating profile'))
if (!createBtn) { console.log('FAIL: create button missing'); process.exit(1) }
createBtn.click()
await new Promise((r) => setTimeout(r, 1500))

html = document.getElementById('root').innerHTML
if (html.includes('First name')) console.log('STEP3 create click: FORM ok')
else if (html.includes('hit an error')) console.log('STEP3 ERROR BOUNDARY CAUGHT. Full text:', html.slice(html.indexOf('hit an error') - 100, html.indexOf('hit an error') + 600))
else console.log('STEP3 BLANK. len:', html.length, '| content:', html.slice(0, 400))

console.log('bottom nav present:', html.includes('bottom-nav') ? 'yes' : 'NO')
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n').slice(0, 3000) : 'NO RUNTIME ERRORS')
process.exit(0)
