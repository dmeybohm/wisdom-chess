import '../../react/src/index.css'
import '../../react/src/Board.css'
import '../../react/src/Positions.css'
import './drag.css'
import { attachBoardDrag } from './drag'

// A board with no engine behind it: the sides alternate, and a piece may go
// to any square its own side does not occupy.

type Color = 'l' | 'd'

interface DemoPiece {
    color: Color
    square: string
    element: HTMLElement
}

const icons = import.meta.glob<string>('../../react/src/assets/Chess_*.svg', {
    eager: true,
    query: '?url',
    import: 'default',
})

function iconFor(type: string, color: Color): string {
    return icons[`../../react/src/assets/Chess_${type}${color}t45.svg`]
}

const FILES = 'abcdefgh'
const BACK_RANK = 'rnbqkbnr'

const root = document.getElementById('root')!
root.innerHTML = `
    <div class="demo">
        <section class="board"></section>
        <p class="status"></p>
        <button type="button" class="flip">Flip board</button>
    </div>
`
const board = root.querySelector<HTMLElement>('.board')!
const status = root.querySelector<HTMLElement>('.status')!

const squares = new Map<string, HTMLElement>()
for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
        const square = document.createElement('div')
        square.className = row % 2 > 0 ? 'square odd' : 'square'
        squares.set(FILES[col] + (8 - row), square)
        board.append(square)
    }
}

const pieces: DemoPiece[] = []
let turn: Color = 'l'
let focused = ''
let flipped = false

function addPiece(type: string, color: Color, square: string) {
    const element = document.createElement('div')
    const image = document.createElement('img')
    image.alt = 'piece'
    image.draggable = false
    image.src = iconFor(type, color)
    element.append(image)
    board.append(element)
    pieces.push({ color, square, element })
}

for (let col = 0; col < 8; col++) {
    addPiece(BACK_RANK[col], 'd', FILES[col] + 8)
    addPiece('p', 'd', FILES[col] + 7)
    addPiece('p', 'l', FILES[col] + 2)
    addPiece(BACK_RANK[col], 'l', FILES[col] + 1)
}

function pieceAt(square: string) {
    return pieces.find(piece => piece.square === square)
}

function render(message?: string) {
    for (const piece of pieces) {
        const isFocused = piece.square === focused
        piece.element.className = `piece ${piece.square}${isFocused ? ' focused' : ''}${
            piece.element.classList.contains('dragging') ? ' dragging' : ''
        }`
        piece.element.dataset.square = piece.square
    }
    board.classList.toggle('flipped', flipped)
    const side = turn === 'l' ? 'White' : 'Black'
    status.textContent = message ? `${message}. ${side} to move.` : `${side} to move.`
}

function move(src: string, dst: string): boolean {
    const piece = pieceAt(src)
    const target = pieceAt(dst)
    if (!piece || piece.color !== turn || target?.color === turn) {
        return false
    }
    if (target) {
        target.element.remove()
        pieces.splice(pieces.indexOf(target), 1)
    }
    piece.square = dst
    turn = turn === 'l' ? 'd' : 'l'
    focused = ''
    render(`${src} to ${dst}`)
    return true
}

attachBoardDrag({
    board,
    isFlipped: () => flipped,
    canDrag: square => pieceAt(square)?.color === turn,
    onDrop: (src, dst) => {
        const moved = move(src, dst)
        if (!moved) {
            render(`${src} to ${dst} refused`)
        }
        return moved
    },
    onClick: square => {
        if (focused && focused !== square && move(focused, square)) {
            return
        }
        focused = focused !== square && pieceAt(square)?.color === turn ? square : ''
        render()
    },
    onDragOver: square => {
        for (const [name, element] of squares) {
            element.classList.toggle('drag-over', name === square)
        }
    },
})

root.querySelector('.flip')!.addEventListener('click', () => {
    flipped = !flipped
    render()
})

render()
