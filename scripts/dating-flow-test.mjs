import { JSDOM } from 'jsdom'

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: 'https://localhost/',
  pretendToBeVisual: true,
})

globalThis.window = dom.window
globalThis.document = dom.window.document
Object.defineProperty(globalThis, 'navigator', { value: dom.window.navigator, configurable: true })
globalThis.localStorage = dom.window.localStorage
globalThis.HTMLCanvasElement = dom.window.HTMLCanvasElement
globalThis.getComputedStyle = dom.window.getComputedStyle
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0)
globalThis.cancelAnimationFrame = (id) => clearTimeout(id)

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { DatingScreen } = await import('../src/screens/dating.tsx')

const errors = []

const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => {
    errors.push('RECOVERABLE: ' + (err?.message || err))
  },
})

root.render(
  React.createElement(DatingScreen, { myId: '11111111-1111-1111-1111-111111111111', onBack: () => {}, notification: null })
)

await new Promise((r) => setTimeout(r, 800))

const html1 = document.getElementById('root').innerHTML
console.log('--- AFTER MOUNT (no dating profile) ---')
console.log(html1.includes('Welcome to NEIGBOR Dating') ? 'PASS: welcome screen shown' : 'FAIL: welcome screen NOT shown')
console.log(html1.includes('Create dating profile') ? 'PASS: create button present' : 'FAIL: create button missing')

const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Create dating profile'))
if (!btn) {
  console.log('FAIL: cannot find button')
  process.exit(1)
}

btn.click()
await new Promise((r) => setTimeout(r, 400))

const html2 = document.getElementById('root').innerHTML
console.log('--- AFTER CLICK ---')
console.log(html2.includes('First name') ? 'PASS: profile form shown' : 'FAIL: profile form NOT shown')
console.log(html2.includes('Create dating profile') && !html2.includes('First name') ? 'SCREEN BLANK/LANDING ELSEWHERE' : 'screen rendered')

if (errors.length) {
  console.log('--- RUNTIME ERRORS ---')
  for (const e of errors) console.log(e)
} else {
  console.log('--- NO RUNTIME ERRORS CAPTURED ---')
}

process.exit(0)
