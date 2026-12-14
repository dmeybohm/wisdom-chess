import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachBoardDrag, squareAt, BoardDragOptions } from './drag'

const SQUARE = 40

function makeBoard(): HTMLElement {
    const board = document.createElement('section')
    board.getBoundingClientRect = () => new DOMRect(100, 200, SQUARE * 8, SQUARE * 8)
    board.setPointerCapture = vi.fn()
    document.body.append(board)
    return board
}

function addSquare(board: HTMLElement, square: string): HTMLElement {
    const element = document.createElement('div')
    element.className = 'square'
    element.dataset.square = square
    board.append(element)
    return element
}

function addPiece(board: HTMLElement, square: string): HTMLElement {
    const piece = document.createElement('div')
    piece.className = `piece ${square}`
    piece.dataset.square = square
    piece.append(document.createElement('img'))
    board.append(piece)
    return piece
}

// The middle of a square, as the unflipped board shows it.
function centerOf(square: string) {
    const col = square.charCodeAt(0) - 'a'.charCodeAt(0)
    const row = 8 - Number(square[1])
    return { clientX: 100 + col * SQUARE + SQUARE / 2, clientY: 200 + row * SQUARE + SQUARE / 2 }
}

function pointer(
    target: Element,
    type: string,
    at: { clientX: number; clientY: number },
    init: PointerEventInit = {},
) {
    target.dispatchEvent(
        new PointerEvent(type, {
            bubbles: true,
            isPrimary: true,
            pointerId: 1,
            pointerType: 'mouse',
            button: 0,
            ...at,
            ...init,
        }),
    )
}

describe('squareAt', () => {
    let board: HTMLElement

    beforeEach(() => {
        board = makeBoard()
    })
    afterEach(() => board.remove())

    it('maps the corners', () => {
        expect(squareAt(board, 101, 201, false)).toBe('a8')
        expect(squareAt(board, 419, 519, false)).toBe('h1')
    })

    it('maps the corners of a flipped board', () => {
        expect(squareAt(board, 101, 201, true)).toBe('h1')
        expect(squareAt(board, 419, 519, true)).toBe('a8')
    })

    it('is null off the board', () => {
        expect(squareAt(board, 99, 300, false)).toBeNull()
        expect(squareAt(board, 300, 521, false)).toBeNull()
    })

    it('is null for a board with no size', () => {
        board.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0)
        expect(squareAt(board, 0, 0, false)).toBeNull()
    })
})

describe('attachBoardDrag', () => {
    let board: HTMLElement
    let piece: HTMLElement
    let flipped: boolean
    let options: BoardDragOptions
    let detach: () => void

    beforeEach(() => {
        board = makeBoard()
        piece = addPiece(board, 'e2')
        flipped = false
        options = {
            board,
            isFlipped: () => flipped,
            canDrag: vi.fn(() => true),
            onDrop: vi.fn(() => true),
            onClick: vi.fn(),
            onDragOver: vi.fn(),
        }
        detach = attachBoardDrag(options)
    })
    afterEach(() => {
        detach()
        board.remove()
    })

    function drag(from: string, to: string, init: PointerEventInit = {}) {
        pointer(piece.firstElementChild!, 'pointerdown', centerOf(from), init)
        pointer(board, 'pointermove', centerOf(to), init)
        pointer(board, 'pointerup', centerOf(to), init)
    }

    it('drops a dragged piece on the square under the pointer', () => {
        drag('e2', 'e4')
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
        expect(options.onClick).not.toHaveBeenCalled()
        expect(board.setPointerCapture).toHaveBeenCalledWith(1)
    })

    it('drags by touch', () => {
        drag('e2', 'e4', { pointerType: 'touch' })
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
    })

    it('moves the piece with the pointer', () => {
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointermove', centerOf('f4'))
        expect(piece.classList.contains('dragging')).toBe(true)
        expect(piece.style.translate).toBe('40px -80px')

        pointer(board, 'pointerup', centerOf('f4'))
        expect(piece.classList.contains('dragging')).toBe(false)
        expect(piece.style.translate).toBe('')
    })

    it('reverses the offset on a flipped board', () => {
        flipped = true
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointermove', { clientX: 300, clientY: 300 })
        const start = centerOf('e2')
        expect(piece.style.translate).toBe(`${start.clientX - 300}px ${start.clientY - 300}px`)

        pointer(board, 'pointerup', { clientX: 101, clientY: 201 })
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'h1')
    })

    it('reports the square under the dragged piece', () => {
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointermove', centerOf('e3'))
        pointer(board, 'pointermove', centerOf('e3'))
        pointer(board, 'pointermove', centerOf('e4'))
        pointer(board, 'pointerup', centerOf('e4'))
        expect(vi.mocked(options.onDragOver!).mock.calls).toEqual([['e3'], ['e4'], [null]])
    })

    it('clicks when the pointer barely moves', () => {
        const at = centerOf('e2')
        pointer(piece, 'pointerdown', at)
        pointer(board, 'pointermove', { clientX: at.clientX + 2, clientY: at.clientY })
        pointer(board, 'pointerup', { clientX: at.clientX + 2, clientY: at.clientY })
        expect(options.onClick).toHaveBeenCalledWith('e2')
        expect(options.onDrop).not.toHaveBeenCalled()
        expect(piece.classList.contains('dragging')).toBe(false)
    })

    it('clicks an empty square', () => {
        const square = addSquare(board, 'e4')
        pointer(square, 'pointerdown', centerOf('e4'))
        pointer(board, 'pointerup', centerOf('e4'))
        expect(options.onClick).toHaveBeenCalledWith('e4')
    })

    it('takes the square from the element pressed, not from its position', () => {
        const square = addSquare(board, 'a1')
        board.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0)
        pointer(square, 'pointerdown', centerOf('h8'))
        pointer(board, 'pointerup', centerOf('h8'))
        expect(options.onClick).toHaveBeenCalledWith('a1')
    })

    it('ignores a press on a board descendant with no square', () => {
        const dialog = document.createElement('div')
        dialog.className = 'piece pawn-promotion-dialog e8'
        dialog.append(document.createElement('img'))
        board.append(dialog)

        pointer(dialog.firstElementChild!, 'pointerdown', centerOf('e8'))
        pointer(board, 'pointermove', centerOf('e6'))
        pointer(board, 'pointerup', centerOf('e6'))
        expect(options.onClick).not.toHaveBeenCalled()
        expect(options.onDrop).not.toHaveBeenCalled()
        expect(dialog.classList.contains('dragging')).toBe(false)
    })

    it('ignores a press on the board itself', () => {
        pointer(board, 'pointerdown', centerOf('e4'))
        pointer(board, 'pointerup', centerOf('e4'))
        expect(options.onClick).not.toHaveBeenCalled()
    })

    it('does not drag a piece that may not move', () => {
        vi.mocked(options.canDrag).mockReturnValue(false)
        drag('e2', 'e4')
        expect(options.onDrop).not.toHaveBeenCalled()
        expect(options.onClick).not.toHaveBeenCalled()
        expect(piece.style.translate).toBe('')
    })

    it('puts the piece back when dropped off the board', () => {
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointermove', { clientX: 0, clientY: 0 })
        pointer(board, 'pointerup', { clientX: 0, clientY: 0 })
        expect(options.onDrop).not.toHaveBeenCalled()
        expect(piece.style.translate).toBe('')
        expect(piece.classList.contains('dragging')).toBe(false)
    })

    it('does not drop a piece on its own square', () => {
        const at = centerOf('e2')
        pointer(piece, 'pointerdown', at)
        pointer(board, 'pointermove', centerOf('e4'))
        pointer(board, 'pointerup', { clientX: at.clientX + 8, clientY: at.clientY })
        expect(options.onDrop).not.toHaveBeenCalled()
        expect(options.onClick).not.toHaveBeenCalled()
    })

    it('puts the piece back when the pointer is cancelled', () => {
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointermove', centerOf('e4'))
        pointer(board, 'pointercancel', centerOf('e4'))
        pointer(board, 'pointerup', centerOf('e4'))
        expect(options.onDrop).not.toHaveBeenCalled()
        expect(piece.style.translate).toBe('')
        expect(piece.classList.contains('dragging')).toBe(false)
    })

    it('ignores a second pointer and other buttons', () => {
        pointer(piece, 'pointerdown', centerOf('e2'), { button: 2 })
        pointer(board, 'pointermove', centerOf('e4'))
        expect(piece.classList.contains('dragging')).toBe(false)

        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointermove', centerOf('a8'), { pointerId: 2, isPrimary: false })
        pointer(board, 'pointerup', centerOf('a8'), { pointerId: 2, isPrimary: false })
        expect(options.onDrop).not.toHaveBeenCalled()

        pointer(board, 'pointermove', centerOf('e4'))
        pointer(board, 'pointerup', centerOf('e4'))
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
    })

    it('takes a press after one released off the board', () => {
        const square = addSquare(board, 'e4')
        const outside = document.createElement('div')
        document.body.append(outside)
        pointer(square, 'pointerdown', centerOf('e4'))
        pointer(outside, 'pointerup', { clientX: 0, clientY: 0 })
        outside.remove()

        drag('e2', 'e4')
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
        expect(options.onClick).not.toHaveBeenCalled()
    })

    it('takes a press from another pointer after one released off the board', () => {
        const square = addSquare(board, 'e4')
        pointer(square, 'pointerdown', centerOf('e4'), { pointerType: 'mouse' })
        pointer(document.body, 'pointerup', { clientX: 0, clientY: 0 }, { pointerType: 'mouse' })

        drag('e2', 'e4', { pointerId: 7, pointerType: 'touch' })
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
    })

    it('takes a press from another pointer after a release that was never reported', () => {
        const square = addSquare(board, 'e4')
        pointer(square, 'pointerdown', centerOf('e4'))

        drag('e2', 'e4', { pointerId: 7, pointerType: 'touch' })
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
    })

    it('does not drag a piece released off the board when the pointer moves over it later', () => {
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(document.body, 'pointerup', { clientX: 0, clientY: 0 })
        pointer(board, 'pointermove', centerOf('e4'))

        expect(piece.classList.contains('dragging')).toBe(false)
        expect(piece.style.translate).toBe('')
    })

    it('puts back a dragged piece whose release was missed', () => {
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointermove', centerOf('e4'))
        pointer(piece, 'pointerdown', centerOf('e4'))

        expect(piece.classList.contains('dragging')).toBe(false)
        expect(piece.style.translate).toBe('')
        expect(vi.mocked(options.onDragOver!).mock.calls.at(-1)).toEqual([null])
        expect(options.onDrop).not.toHaveBeenCalled()
    })

    const transition = (target: Element, type: string, propertyName = 'transform') =>
        target.dispatchEvent(new TransitionEvent(type, { bubbles: true, propertyName }))

    it('does not drag while the board turns, and drags again once it stops', () => {
        transition(board, 'transitionrun')
        drag('e2', 'e4')
        expect(options.onDrop).not.toHaveBeenCalled()
        expect(piece.classList.contains('dragging')).toBe(false)

        transition(board, 'transitionend')
        drag('e2', 'e4')
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
    })

    it('drags again once the board stops turning part way', () => {
        transition(board, 'transitionrun')
        transition(board, 'transitioncancel')
        drag('e2', 'e4')
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
    })

    it('still clicks while the board turns', () => {
        transition(board, 'transitionrun')
        pointer(piece, 'pointerdown', centerOf('e2'))
        pointer(board, 'pointerup', centerOf('e2'))
        expect(options.onClick).toHaveBeenCalledWith('e2')
    })

    it('ignores the transitions of a piece and of other properties', () => {
        transition(piece, 'transitionrun')
        transition(board, 'transitionrun', 'opacity')
        drag('e2', 'e4')
        expect(options.onDrop).toHaveBeenCalledWith('e2', 'e4')
    })

    it('stops when detached', () => {
        detach()
        drag('e2', 'e4')
        expect(options.onDrop).not.toHaveBeenCalled()
    })
})
