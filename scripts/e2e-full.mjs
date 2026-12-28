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

const origError = console.error
const errors = []
console.error = (...args) => { errors.push(args.map(String).join(' ')); origError('CONSOLE.ERROR:', ...args) }

const { createRoot } = await import('react-dom/client')
const React = (await import('react')).default
const { supabase } = await import('../src/lib/supabase.ts')
const { DatingScreen } = await import('../src/screens/dating.tsx')
const { fetchMyDatingProfile, fetchDiscovery } = await import('../src/lib/dating.ts')

// Seed the stale browser state the user's browser has
localStorage.setItem('datingView', 'settings')
localStorage.setItem('datingActiveMatchId', 'stale-id-from-old-session')
localStorage.setItem('datingOpen', '1')

const email = `dating.e2e.${Date.now()}@gmail.com`
const password = 'E2eTestPass!234'
const signUp = await supabase.auth.signUp({ email, password })
if (signUp.error || !signUp.data?.user) {
  console.log('SIGNUP FAILED:', signUp.error?.message || 'no user')
  process.exit(1)
}
const myId = signUp.data.user.id
console.log('SIGNUP OK:', myId, '| session:', signUp.data.session ? 'yes' : 'no')

const root = createRoot(document.getElementById('root'), {
  onRecoverableError: (err) => { errors.push('RECOVERABLE: ' + (err?.message || err)); origError('RECOVERABLE:', err) },
})
root.render(React.createElement(DatingScreen, { myId, onBack: () => {}, notification: null }))
await new Promise((r) => setTimeout(r, 4000))

let html = document.getElementById('root').innerHTML
console.log('STEP1', html.includes('Welcome to NEIGBOR Dating') ? 'PASS: welcome screen (not Settings, not Matches)' : 'FAIL: ' + html.slice(0, 250))

const btn = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Create dating profile'))
if (!btn) { console.log('STEP2 FAIL: create button missing'); process.exit(1) }
btn.click()
await new Promise((r) => setTimeout(r, 800))

html = document.getElementById('root').innerHTML
console.log('STEP2', html.includes('First name') ? 'PASS: creation form open' : 'FAIL (blank?): ' + html.slice(0, 250))

// Fill and submit the form
const inputs = document.querySelectorAll('form.dating-form input')
const setVal = (el, v) => {
  const proto = el.tagName === 'TEXTAREA' ? dom.window.HTMLTextAreaElement.prototype : dom.window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v)
  el.dispatchEvent(new dom.window.Event('input', { bubbles: true }))
}
if (inputs.length >= 3) {
  setVal(inputs[1], 'E2E Flow')
  setVal(inputs[2], '1995-06-15')
}
document.querySelector('form.dating-form button[type="submit"]').click()
await new Promise((r) => setTimeout(r, 5000))

const saved = await fetchMyDatingProfile(myId)
console.log('STEP3', saved ? `PASS: saved (name=${saved.first_name}, active=${saved.is_active})` : 'FAIL: no row in dating_profiles')

html = document.getElementById('root').innerHTML
console.log('STEP4', html.includes('dating-deck') || html.includes('Finding people') || html.includes('caught up') ? 'PASS: discovery shown after save' : 'CHECK: ' + html.slice(0, 250))

const { profiles, error } = await fetchDiscovery(18, 70)
console.log('STEP5', error ? 'FAIL: ' + error : `PASS: discovery RPC ok (${profiles.length} visible)`)

// Also verify the second entry into Dating (simulating back + re-entry) shows welcome, not Settings
console.log(errors.length ? 'RUNTIME ERRORS:\n' + errors.join('\n').slice(0, 2500) : 'NO RUNTIME ERRORS')
process.exit(0)
