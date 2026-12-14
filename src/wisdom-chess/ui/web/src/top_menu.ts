import { h } from './dom'
import WhiteRook from './assets/Chess_rlt45.svg'
import DownArrow from './assets/bxs-down-arrow.svg'
import './TopMenu.css'

export interface TopMenuProps {
    newGameClicked: () => void
    settingsClicked: () => void
    aboutClicked: () => void
}

function logoAndBrand(isMobile: boolean) {
    const logo = h(
        'div',
        { className: `wisdom-chess-logo ${isMobile ? 'is-mobile' : 'is-desktop'}` },
        h('img', { src: WhiteRook, alt: '', width: 32, height: 32 }),
        h('div', null, 'Wisdom Chess'),
    )
    if (isMobile) {
        logo.append(
            h('img', {
                className: 'menu-arrow',
                src: DownArrow,
                alt: 'Menu',
                width: 12,
                height: 12,
            }),
        )
    }
    return logo
}

/**
 * The bar above the board. On a narrow screen its menu opens from the logo.
 */
export class TopMenu {
    readonly element: HTMLElement
    private readonly menu: HTMLUListElement
    private readonly mobileLogo: HTMLElement
    private readonly closeOnClickElsewhere = (event: MouseEvent) => {
        if (!this.mobileLogo.contains(event.target as Node)) {
            this.menu.classList.remove('is-open')
        }
    }

    constructor(props: TopMenuProps) {
        const item = (text: string, onclick: () => void) => h('li', null, h('a', { onclick }, text))

        this.menu = h(
            'ul',
            { className: 'menu' },
            item('New Game', props.newGameClicked),
            item('Settings', props.settingsClicked),
            item('About', props.aboutClicked),
            h(
                'li',
                null,
                h('a', { href: '/qml/', target: '_blank', rel: 'noopener' }, 'QML Version'),
            ),
        )

        this.mobileLogo = logoAndBrand(true)
        this.mobileLogo.addEventListener('click', event => {
            event.preventDefault()
            this.menu.classList.toggle('is-open')
        })

        this.element = h(
            'div',
            { className: 'top-menu-container' },
            h('div', { className: 'top-menu' }, logoAndBrand(false), this.mobileLogo, this.menu),
        )
        document.addEventListener('click', this.closeOnClickElsewhere)
    }

    destroy() {
        document.removeEventListener('click', this.closeOnClickElsewhere)
    }
}
