const HAPTICS_KEY = 'paigow_haptics'

export function loadHaptics() {
  try {
    return localStorage.getItem(HAPTICS_KEY) !== '0'
  } catch {
    return true
  }
}

let enabled = loadHaptics()

export function setHapticsEnabled(value) {
  enabled = value
  try {
    localStorage.setItem(HAPTICS_KEY, value ? '1' : '0')
  } catch {}
}

// iOS Safari has no navigator.vibrate, but (17.4+) toggling a hidden
// <input type="checkbox" switch> from a user gesture produces a light tap.
let iosLabel = null
function iosTick() {
  if (typeof document === 'undefined') return
  if (!iosLabel) {
    iosLabel = document.createElement('label')
    iosLabel.setAttribute('aria-hidden', 'true')
    iosLabel.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;'
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.setAttribute('switch', '')
    iosLabel.appendChild(input)
    document.body.appendChild(iosLabel)
  }
  iosLabel.click()
}

// pattern: ms or [vibrate, pause, vibrate, ...]
function buzz(pattern) {
  if (!enabled || typeof navigator === 'undefined') return
  try {
    if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern)
    else iosTick()
  } catch {}
}

export const haptic = {
  select: () => buzz(8),
  move: () => buzz(14),
  deal: () => buzz([18, 40, 18]),
  confirm: () => buzz(20),
  warn: () => buzz([30, 40, 30]),
  win: () => buzz([25, 50, 25, 50, 60]),
  loss: () => buzz(70),
  push: () => buzz([20, 40, 20]),
}
