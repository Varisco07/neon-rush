// Some tablet browsers still zoom on a second tap despite touch-action.
// Driving uses pointer events, so the browser's subsequent tap is redundant.
let previous
function clearTap() {
  previous = null
}
// A scroll or pinch should never turn into a second button click.
document.addEventListener('touchmove', clearTap, {
  capture: true,
  passive: true,
})
document.addEventListener('touchcancel', clearTap, { capture: true })
document.addEventListener(
  'touchend',
  (event) => {
    const target = event.target
    if (target.closest('#scene, #touch')) {
      previous = null
      if (event.cancelable) event.preventDefault()
      return
    }
    if (
      event.touches.length ||
      event.changedTouches.length !== 1 ||
      target.closest('input, select, textarea, [contenteditable]')
    ) {
      previous = null
      return
    }
    const { clientX: x, clientY: y } = event.changedTouches[0]
    const time = event.timeStamp
    const repeat =
      previous &&
      time - previous.time < 400 &&
      Math.hypot(x - previous.x, y - previous.y) < 48
    previous = { x, y, time }
    if (!repeat || !event.cancelable || event.defaultPrevented) return
    event.preventDefault()
    // Canceling touchend also suppresses the button's native click.
    const button = target.closest('button, a')
    if (button && button.contains(document.elementFromPoint(x, y)))
      button.click()
  },
  { capture: true, passive: false },
)
