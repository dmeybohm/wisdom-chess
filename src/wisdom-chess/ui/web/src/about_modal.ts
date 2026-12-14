import { a, button, div, h1, p } from './dom'
import { CloseDialog, openModal } from './modal'
import './AboutModal.css'

export function openAboutModal(parent: HTMLElement, onClose: () => void): CloseDialog {
    return openModal(
        parent,
        div(
            { className: 'about-modal-content' },
            h1('About Wisdom Chess'),
            p('Wisdom Chess © David Meybohm 2023'),
            p('Images © Colin M.L. Burnett and used under creative commons license.'),
            p('Box icons © boxicons.com and used under creative commons license.'),
            p(
                a(
                    { target: '_blank', href: 'https://github.com/dmeybohm/wisdom-chess' },
                    'View the source',
                ),
            ),
            button({ type: 'button', className: 'btn-highlight', onclick: onClose }, 'OK'),
        ),
    )
}
