import { div } from './dom'

/**
 * Removes an open dialog.
 */
export type CloseDialog = () => void

/**
 * Shows the children in a dialog over a grey overlay, at the end of the
 * parent.
 */
export function openModal(parent: HTMLElement, ...children: Array<Node | string>): CloseDialog {
    const overlay = div({ className: 'modal-overlay' })
    const frame = div({ className: 'modal' }, ...children)
    parent.append(overlay, frame)
    return () => {
        overlay.remove()
        frame.remove()
    }
}
