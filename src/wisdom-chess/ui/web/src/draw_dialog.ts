import { h } from './dom'
import { CloseDialog, openModal } from './modal'
import './DrawDialog.css'

export type DrawDialogProps = {
    title: string
    message: string
    onAccepted: () => void
    onDeclined: () => void
}

export function openDrawDialog(parent: HTMLElement, props: DrawDialogProps): CloseDialog {
    return openModal(
        parent,
        h('h1', null, props.title),
        h(
            'form',
            { className: 'draw-dialog' },
            h('p', null, props.message),
            h('p', null, 'Do you want to declare a draw?'),
            h(
                'div',
                { className: 'buttons' },
                h('button', { type: 'button', onclick: props.onAccepted }, 'Yes'),
                h('button', { type: 'button', onclick: props.onDeclined }, 'No'),
            ),
        ),
    )
}
