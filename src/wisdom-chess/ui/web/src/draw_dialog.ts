import { button, div, form, h1, p } from './dom'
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
        h1(props.title),
        form(
            { className: 'draw-dialog' },
            p(props.message),
            p('Do you want to declare a draw?'),
            div(
                { className: 'buttons' },
                button({ type: 'button', onclick: props.onAccepted }, 'Yes'),
                button({ type: 'button', onclick: props.onDeclined }, 'No'),
            ),
        ),
    )
}
