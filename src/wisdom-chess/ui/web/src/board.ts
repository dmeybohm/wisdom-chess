import { h } from './dom'
import { createPromotionDialog } from './promotion_dialog'
import { Piece, PieceColor, PieceType } from './lib/wisdom_chess'
import './Board.css'
import './Positions.css'

export interface BoardProps {
    pieces: Piece[]
    focusedSquare: string
    flipped: boolean
    pawnPromotionDialogSquare: string
    currentTurn: PieceColor
}

interface PieceElement {
    element: HTMLElement
    image: HTMLImageElement
    square: string
}

const FILES = 'abcdefgh'

/**
 * The squares and the pieces over them. A piece keeps its element while it
 * stays on the board, so a move changes the element's square class.
 */
export class Board {
    readonly element = h('section', { className: 'board' })
    private readonly squares = new Map<string, HTMLElement>()
    private readonly pieces = new Map<number, PieceElement>()
    private promotion: { square: string; element: HTMLElement } | null = null

    constructor(private readonly onPromotion: (piece: PieceType) => void) {
        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const name = FILES[col] + (8 - row)
                const square = h('div', { className: row % 2 > 0 ? 'square odd' : 'square' })
                square.dataset.square = name
                this.squares.set(name, square)
                this.element.append(square)
            }
        }
    }

    update(props: BoardProps) {
        this.element.classList.toggle('flipped', props.flipped)

        const present = new Set<number>()
        for (const piece of props.pieces) {
            present.add(piece.id)
            const shown = this.pieces.get(piece.id) ?? this.addPiece(piece)
            if (shown.square !== piece.position) {
                shown.element.classList.replace(shown.square, piece.position)
                shown.element.dataset.square = piece.position
                shown.square = piece.position
            }
            if (shown.image.getAttribute('src') !== piece.icon) {
                shown.image.src = piece.icon
            }
            shown.element.classList.toggle('focused', piece.position === props.focusedSquare)
        }
        for (const [id, shown] of this.pieces) {
            if (!present.has(id)) {
                shown.element.remove()
                this.pieces.delete(id)
            }
        }

        this.updatePromotion(props.pawnPromotionDialogSquare, props.currentTurn)
    }

    /**
     * Outlines the square, or no square when null.
     */
    setDragOver(square: string | null) {
        for (const [name, element] of this.squares) {
            element.classList.toggle('drag-over', name === square)
        }
    }

    private addPiece(piece: Piece): PieceElement {
        const image = h('img', { alt: 'piece', draggable: false })
        const element = h('div', { className: `piece ${piece.position}` }, image)
        element.dataset.square = piece.position
        this.element.insertBefore(element, this.promotion?.element ?? null)
        const shown = { element, image, square: piece.position }
        this.pieces.set(piece.id, shown)
        return shown
    }

    private updatePromotion(square: string, color: PieceColor) {
        if (this.promotion?.square === square) {
            return
        }
        this.promotion?.element.remove()
        this.promotion = null
        if (square) {
            const element = createPromotionDialog(square, color, this.onPromotion)
            this.element.append(element)
            this.promotion = { square, element }
        }
    }
}
