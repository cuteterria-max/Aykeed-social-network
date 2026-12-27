import { JSDOM } from 'jsdom'
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', { url: 'https://localhost/', pretendToBeVisual: true })
globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.localStorage = dom.window.localStorage
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)

const origError = console.error
const errors = []
console.error = (...args) => { errors.push(args.map(String).join(' ')); origError('CONSOLE.ERROR:', ...args) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { DatingScreen } = await import('../src/screens/dating.tsx')

const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => { errors.push('RECOVERABLE: ' + (err?.message || err)); origError('RECOVERABLE:', err) },
})
root.render(React.createElement(DatingScreen, { myId: '11111111-1111-1111-1111-111111111111', onBack: () => {}, notification: null }))

await new Promise((r) => setTimeout(r, 2500))
const html1 = document.getElementById('root').innerHTML
console.log(html1.includes('Welcome to NEIGBOR Dating') ? 'STEP1 PASS: welcome screen' : 'STEP1 FAIL: ' + html1.slice(0, 200))

const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Create dating profile'))
if (!btn) { console.log('FAIL: button missing'); process.exit(1) }
btn.click()
await new Promise((r) => setTimeout(r, 600))

const html2 = document.getElementById('root').innerHTML
console.log(html2.includes('First name') ? 'STEP2 PASS: profile form shown' : 'STEP2 FAIL: form NOT shown')
console.log('html2 length:', html2.length)
console.log(html2.slice(0, 600))
console.log(errors.length ? 'ERRORS:\n' + errors.join('\n').slice(0, 3000) : 'NO RUNTIME ERRORS')
process.exit(0)
