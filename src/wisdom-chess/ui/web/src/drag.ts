export interface BoardDragOptions {
    /**
     * The board element. A square or a piece is a descendant with its square
     * in `data-square`, and a piece also has the class `piece`.
     */
    board: HTMLElement

    isFlipped(): boolean

    canDrag(square: string): boolean

    /**
     * A piece was dropped on another square. Returns whether the move was
     * made, and if so the piece's element is already at its new square.
     */
    onDrop(src: string, dst: string): boolean

    /**
     * A square was pressed and released without a drag.
     */
    onClick(square: string): void

    /**
     * The square under a dragged piece changed; null off the board or when
     * the drag ends.
     */
    onDragOver?(square: string | null): void
}

interface Press {
    pointerId: number
    square: string
    piece: HTMLElement | null
    startX: number
    startY: number
    dragging: boolean
    over: string | null
}

const FILES = 'abcdefgh'

function dragThreshold(event: PointerEvent): number {
    return event.pointerType === 'mouse' ? 4 : 10
}

/**
 * The square at a viewport position, or null off the board.
 */
export function squareAt(
    board: HTMLElement,
    clientX: number,
    clientY: number,
    flipped: boolean,
): string | null {
    const rect = board.getBoundingClientRect()
    const border = board.clientLeft
    const size = (rect.width - border * 2) / 8
    if (!(size > 0)) {
        return null
    }

    let col = Math.floor((clientX - rect.left - border) / size)
    let row = Math.floor((clientY - rect.top - border) / size)
    if (col < 0 || col > 7 || row < 0 || row > 7) {
        return null
    }
    if (flipped) {
        col = 7 - col
        row = 7 - row
    }
    return FILES[col] + (8 - row)
}

function settle(piece: HTMLElement, animate: boolean) {
    if (animate) {
        piece.classList.remove('dragging')
        piece.style.translate = ''
        return
    }
    // Commit the new position while transitions are still off, so the piece
    // does not slide in from the square it left.
    piece.style.translate = ''
    void piece.offsetWidth
    piece.classList.remove('dragging')
}

/**
 * Moves pieces on a board by mouse, pen or touch. Returns a function that
 * detaches it.
 */
export function attachBoardDrag(options: BoardDragOptions): () => void {
    const { board } = options
    let press: Press | null = null

    // The square under the pointer comes from the board's rectangle, which
    // is wrong while the board turns, so a press then only clicks.
    let rotating = false
    function onTransition(event: TransitionEvent) {
        if (event.target === board && event.propertyName === 'transform') {
            rotating = event.type === 'transitionrun'
        }
    }

    function squareUnder(event: PointerEvent) {
        return squareAt(board, event.clientX, event.clientY, options.isFlipped())
    }

    function onPointerDown(event: PointerEvent) {
        // A new press means the last one ended, even if its release was never
        // reported. A second finger is not primary, and does not end it.
        if (press && event.isPrimary) {
            cancelPress()
        }
        if (press || !event.isPrimary || event.button !== 0) {
            return
        }
        const pressed = (event.target as Element).closest<HTMLElement>('[data-square]')
        if (!pressed || !board.contains(pressed)) {
            return
        }
        const square = pressed.dataset.square!
        const piece = pressed.classList.contains('piece') ? pressed : null
        press = {
            pointerId: event.pointerId,
            square,
            piece: piece && !rotating && options.canDrag(square) ? piece : null,
            startX: event.clientX,
            startY: event.clientY,
            dragging: false,
            over: null,
        }
    }

    function onPointerMove(event: PointerEvent) {
        if (!press || event.pointerId !== press.pointerId || !press.piece) {
            return
        }
        const dx = event.clientX - press.startX
        const dy = event.clientY - press.startY
        if (!press.dragging) {
            if (Math.hypot(dx, dy) < dragThreshold(event)) {
                return
            }
            press.dragging = true
            board.setPointerCapture(event.pointerId)
            press.piece.classList.add('dragging')
        }

        // A flipped board is rotated half a turn, and its pieces' axes with it.
        const sign = options.isFlipped() ? -1 : 1
        press.piece.style.translate = `${dx * sign}px ${dy * sign}px`

        const over = squareUnder(event)
        if (over !== press.over) {
            press.over = over
            options.onDragOver?.(over)
        }
    }

    function onPointerUp(event: PointerEvent) {
        if (!press || event.pointerId !== press.pointerId) {
            return
        }
        const { square, piece, dragging, startX, startY } = press
        press = null

        if (!dragging || !piece) {
            const moved = Math.hypot(event.clientX - startX, event.clientY - startY)
            if (moved < dragThreshold(event)) {
                options.onClick(square)
            }
            return
        }

        options.onDragOver?.(null)
        const dst = squareUnder(event)
        const moved = dst !== null && dst !== square && options.onDrop(square, dst)
        settle(piece, !moved)
    }

    function onPointerCancel(event: PointerEvent) {
        if (press && event.pointerId === press.pointerId) {
            cancelPress()
        }
    }

    function cancelPress() {
        if (!press) {
            return
        }
        const { piece, dragging } = press
        press = null
        if (dragging && piece) {
            options.onDragOver?.(null)
            settle(piece, true)
        }
    }

    board.addEventListener('pointerdown', onPointerDown)
    board.addEventListener('pointermove', onPointerMove)
    // A press can end off the board, where only the window sees it.
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerCancel)
    board.addEventListener('transitionrun', onTransition)
    board.addEventListener('transitionend', onTransition)
    board.addEventListener('transitioncancel', onTransition)

    return () => {
        board.removeEventListener('pointerdown', onPointerDown)
        board.removeEventListener('pointermove', onPointerMove)
        window.removeEventListener('pointerup', onPointerUp)
        window.removeEventListener('pointercancel', onPointerCancel)
        board.removeEventListener('transitionrun', onTransition)
        board.removeEventListener('transitionend', onTransition)
        board.removeEventListener('transitioncancel', onTransition)
    }
}
