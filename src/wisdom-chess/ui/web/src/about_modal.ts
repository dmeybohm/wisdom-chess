import { h } from './dom'
import { CloseDialog, openModal } from './modal'
import './AboutModal.css'

export function openAboutModal(parent: HTMLElement, onClose: () => void): CloseDialog {
    return openModal(
        parent,
        h(
            'div',
            { className: 'about-modal-content' },
            h('h1', null, 'About Wisdom Chess'),
            h('p', null, 'Wisdom Chess © David Meybohm 2023'),
            h('p', null, 'Images © Colin M.L. Burnett and used under creative commons license.'),
            h('p', null, 'Box icons © boxicons.com and used under creative commons license.'),
            h(
                'p',
                null,
                h(
                    'a',
                    { target: '_blank', href: 'https://github.com/dmeybohm/wisdom-chess' },
                    'View the source',
                ),
            ),
            h('button', { type: 'button', className: 'btn-highlight', onclick: onClose }, 'OK'),
        ),
    )
}
