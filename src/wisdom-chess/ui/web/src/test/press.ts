// Presses and releases the element without moving, as a mouse click does:
// the pointer events the board listens to, then the click that buttons and
// links listen to.
export function press(target: Element) {
    const init = { bubbles: true, isPrimary: true, pointerId: 1, pointerType: 'mouse', button: 0 }
    target.dispatchEvent(new PointerEvent('pointerdown', init))
    target.dispatchEvent(new PointerEvent('pointerup', init))
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }))
}
