import { JSDOM } from 'jsdom'
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://localhost/', pretendToBeVisual: true })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.localStorage = dom.window.localStorage
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
dom.window.scrollTo = () => {}
dom.window.matchMedia = () => ({ matches: false, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {} })
dom.window.visualViewport = null

const origError = console.error
const errors = []
console.error = (...args) => { errors.push(args.map(String).join(' ').slice(0, 300)); origError('CONSOLE.ERROR:', ...args) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
// EXACTLY like main.tsx: StrictMode wrapper
const { DatingScreen } = await import('../src/screens/dating.tsx')
const { ScreenErrorBoundary } = await import('../src/components/shared.tsx')

const MY_ID = '77777777-7777-7777-7777-777777777777'
const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => { errors.push('RECOVERABLE: ' + (err?.message || err)); origError('RECOVERABLE:', err) },
})
root.render(React.createElement(React.StrictMode, null,
  React.createElement(ScreenErrorBoundary, null,
    React.createElement(DatingScreen, { myId: MY_ID, onBack: () => {}, notification: null }))))
await new Promise((r) => setTimeout(r, 4000))

let html = document.getElementById('root').innerHTML
console.log('STEP1:', html.includes('Welcome to NEIGBOR Dating') ? 'WELCOME ok' : html.slice(0, 200))

const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Create dating profile'))
if (!btn) { console.log('STEP2 FAIL: no button'); process.exit(1) }
btn.click()
await new Promise((r) => setTimeout(r, 1000))

html = document.getElementById('root').innerHTML
if (html.includes('First name')) console.log('STEP2: FORM ok')
else if (html.includes('hit an error')) console.log('STEP2: ERROR BOUNDARY CAUGHT:', html.slice(html.indexOf('hit an error'), html.indexOf('hit an error') + 400))
else console.log('STEP2: BLANK. HTML len:', html.length, '|', html.slice(0, 300))

console.log(errors.length ? 'ERRORS:\n' + errors.join('\n').slice(0, 2500) : 'NO RUNTIME ERRORS')
process.exit(0)
