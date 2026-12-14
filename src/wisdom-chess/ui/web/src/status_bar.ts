import { h } from './dom'
import { PieceColor, pieceColorToString } from './lib/wisdom_chess'

export interface StatusBarProps {
    currentTurn: PieceColor
    inCheck: boolean
    moveStatus: string
    gameOverStatus: string
}

// The engine marks bold text in its status messages with <strong> tags.
function strongly(message: string): Array<Node | string> {
    const parts = message.split(/<strong>(.*?)<\/strong>/)
    return parts.map((part, i) => (i % 2 === 1 ? h('strong', null, part) : part))
}

export class StatusBar {
    readonly element = h('div', { className: 'status-bar' })
    private readonly turn = h('div')
    private readonly move = h('div')

    constructor() {
        this.element.append(this.turn, this.move)
    }

    update(props: StatusBarProps) {
        if (props.gameOverStatus) {
            this.turn.replaceChildren(...strongly(props.gameOverStatus))
        } else {
            this.turn.replaceChildren(
                h('strong', null, pieceColorToString(props.currentTurn)),
                ' to move',
            )
        }

        const check = props.inCheck && !props.gameOverStatus ? 'Check!' : ''
        this.move.textContent = [props.moveStatus, check].filter(Boolean).join(' - ')
    }
}
