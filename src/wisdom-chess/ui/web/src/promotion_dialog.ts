import { h } from './dom'
import { PieceColor, PieceType, WisdomChess, pieceIcon } from './lib/wisdom_chess'

/**
 * The four pieces a pawn can become, over the promotion square. A piece is
 * chosen by selecting it and then pressing it again.
 */
export function createPromotionDialog(
    square: string,
    color: PieceColor,
    onChosen: (piece: PieceType) => void,
): HTMLElement {
    const wisdomChess = WisdomChess()
    const reversed = square.charAt(1) === '1'
    const dialog = h('div', {
        className: `piece pawn-promotion-dialog ${square}${reversed ? ' reversed' : ''}`,
    })

    let selected: HTMLElement | null = null
    for (const type of [
        wisdomChess.Queen,
        wisdomChess.Rook,
        wisdomChess.Bishop,
        wisdomChess.Knight,
    ]) {
        const choice = h(
            'div',
            { className: 'pawn-promotion-dialog__piece' },
            h('img', { alt: 'piece', draggable: false, src: pieceIcon(type, color) }),
        )
        choice.addEventListener('click', () => {
            if (selected === choice) {
                onChosen(type)
                return
            }
            selected?.classList.remove('selected')
            selected = choice
            choice.classList.add('selected')
        })
        dialog.append(choice)
    }
    return dialog
}
