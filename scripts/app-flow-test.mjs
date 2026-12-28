import { JSDOM } from 'jsdom'

// Seed browser state EXACTLY as the user's browser would have it after
// previously opening Dating: datingOpen=1, plus a stale datingView value.
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'https://localhost/?screen=explore&dating=1',
  pretendToBeVisual: true,
})
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.localStorage = dom.window.localStorage
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)
// jsdom has no scrollTo; App.tsx calls window.scrollTo on navigation
dom.window.scrollTo = () => {}
globalThis.history = dom.window.history
globalThis.URLSearchParams = dom.window.URLSearchParams

localStorage.setItem('datingOpen', '1')
localStorage.setItem('datingView', 'settings') // stale value from prior session
localStorage.setItem('datingActiveMatchId', 'nonexistent-match-id') // stale match id

const origError = console.error
const errors = []
console.error = (...args) => { errors.push(args.map(String).join(' ')); origError('CONSOLE.ERROR:', ...args) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { default: App } = await import('../src/App.tsx')

const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => { errors.push('RECOVERABLE: ' + (err?.message || err)); origError('RECOVERABLE:', err) },
})
root.render(React.createElement(App))

// Wait for auth session to resolve (no session -> login screen)
await new Promise((r) => setTimeout(r, 3000))
let html = document.getElementById('root').innerHTML
console.log('--- STATE 1: fresh visit with stale localStorage, not signed in ---')
console.log(html.includes('Sign in') || html.includes('Log in') || html.includes('Welcome back') ? 'PASS: login shown (expected without session)' : 'UNKNOWN SCREEN: ' + html.slice(0, 200))

console.log('--- SUMMARY ---')
console.log('App mounted without crash:', errors.length === 0 ? 'YES' : 'NO:\n' + errors.join('\n').slice(0, 2000))
process.exit(0)
