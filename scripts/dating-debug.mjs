import { JSDOM } from 'jsdom'
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://localhost/', pretendToBeVisual: true })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.localStorage = dom.window.localStorage
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)

const origError = console.error
console.error = (...args) => { origError('CONSOLE.ERROR:', ...args) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { DatingScreen } = await import('../src/screens/dating.tsx')

const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => origError('RECOVERABLE:', err?.message || err),
})
try {
  root.render(React.createElement(DatingScreen, { myId: '11111111-1111-1111-1111-111111111111', onBack: () => {}, notification: null }))
} catch (e) {
  origError('RENDER THROW:', e?.stack || e)
}
await new Promise((r) => setTimeout(r, 1500))
const html = document.getElementById('root').innerHTML
console.log('HTML LENGTH:', html.length)
console.log(html.slice(0, 3000))
process.exit(0)
