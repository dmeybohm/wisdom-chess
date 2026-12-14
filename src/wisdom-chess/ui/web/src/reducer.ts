import { GameStatus, Piece, PieceColor } from './lib/wisdom_chess'

// What the view reads from the current game after each change.
export type EngineSnapshot = {
    pieces: Piece[]
    currentTurn: PieceColor
    inCheck: boolean
    gameStatus: GameStatus
    moveStatus: string
    gameOverStatus: string
    hasHumanPlayer: boolean
}

export type GameState = EngineSnapshot & {
    focusedSquare: string
    pawnPromotionDialogSquare: string
}

export type Action =
    | { type: 'SYNC'; snapshot: EngineSnapshot }
    | { type: 'FOCUS'; square: string }
    | { type: 'CLEAR_FOCUS' }
    | { type: 'REQUEST_PROMOTION'; src: string; dst: string }

export function initialState(snapshot: EngineSnapshot): GameState {
    return {
        ...snapshot,
        focusedSquare: '',
        pawnPromotionDialogSquare: '',
    }
}

export function reducer(state: GameState, action: Action): GameState {
    switch (action.type) {
        case 'SYNC':
            return { ...state, ...action.snapshot }

        case 'FOCUS':
            return {
                ...state,
                focusedSquare: action.square,
                pawnPromotionDialogSquare: '',
            }

        case 'CLEAR_FOCUS':
            return {
                ...state,
                focusedSquare: '',
                pawnPromotionDialogSquare: '',
            }

        case 'REQUEST_PROMOTION':
            return {
                ...state,
                focusedSquare: action.src,
                pawnPromotionDialogSquare: action.dst,
            }
    }
}
