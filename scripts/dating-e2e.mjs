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

const origError = console.error
const errors = []
console.error = (...args) => { errors.push(args.map(String).join(' ')); origError('CONSOLE.ERROR:', ...args) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { supabase } = await import('../src/lib/supabase.ts')
const { DatingScreen } = await import('../src/screens/dating.tsx')
const { fetchDiscovery, fetchMyDatingProfile } = await import('../src/lib/dating.ts')

const email = `dating-e2e-${Date.now()}@example.com`
const password = 'E2eTestPass!234'

const signUp = await supabase.auth.signUp({ email, password })
if (signUp.error || !signUp.data?.user) {
  console.log('SIGNUP FAILED:', signUp.error?.message || 'no user — email confirmation may be ON, aborting test without creating anything')
  process.exit(1)
}
const myId = signUp.data.user.id
console.log('SIGNUP OK:', myId)

const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => { errors.push('RECOVERABLE: ' + (err?.message || err)); origError('RECOVERABLE:', err) },
})
root.render(React.createElement(DatingScreen, { myId, onBack: () => {}, notification: null }))
await new Promise((r) => setTimeout(r, 3500))

let html = document.getElementById('root').innerHTML
console.log(html.includes('Welcome to NEIGBOR Dating') ? 'STEP1 PASS: welcome screen for new user' : 'STEP1 FAIL: ' + html.slice(0, 300))

const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Create dating profile'))
if (!btn) { console.log('FAIL: button missing'); process.exit(1) }
btn.click()
await new Promise((r) => setTimeout(r, 600))

html = document.getElementById('root').innerHTML
console.log(html.includes('First name') ? 'STEP2 PASS: creation form opens' : 'STEP2 FAIL: form NOT shown')

const form = document.querySelector('form.dating-form')
if (!form) { console.log('FAIL: form element missing'); process.exit(1) }

const setInput = (el, value) => {
  const setter = Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value').set
  setter.call(el, value)
  el.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
}
const inputs = form.querySelectorAll('input')
setInput(inputs[1], 'E2E Tester')
setInput(inputs[2], '1995-06-15')
setInput(inputs[4], 'Lisbon')

const submitBtn = form.querySelector('button[type="submit"]')
submitBtn.click()
await new Promise((r) => setTimeout(r, 4000))

html = document.getElementById('root').innerHTML
const saved = await fetchMyDatingProfile(myId)
console.log(saved ? 'STEP3 PASS: profile saved to DB (first_name=' + saved.first_name + ', is_active=' + saved.is_active + ')' : 'STEP3 FAIL: no row in dating_profiles')
console.log(html.includes('dating-deck') || html.includes('Finding people') || html.includes("caught up") ? 'STEP4 PASS: discovery deck visible after save' : 'STEP4 CHECK: post-save screen = ' + html.slice(0, 300))

const { profiles, error } = await fetchDiscovery(18, 70)
console.log(error ? 'STEP5 FAIL: discovery error: ' + error : 'STEP5 ' + (profiles.some((p) => p.user_id === myId) ? 'UNEXPECTED: own profile in discovery (self should be excluded)' : 'PASS: discovery RPC works, ' + profiles.length + ' profiles visible, own profile correctly excluded'))

console.log(errors.length ? 'RUNTIME ERRORS:\n' + errors.join('\n').slice(0, 3000) : 'NO RUNTIME ERRORS')
process.exit(0)
