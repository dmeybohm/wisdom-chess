import { afterEach, describe, it, expect, beforeEach, vi } from 'vitest'
import { App } from './app'
import type {
    WisdomWindow,
    Game,
    GameModel,
    GameSettings,
    PieceColor,
    PieceType,
    ReceiveWorkerMessageCallback,
    WasmObject,
    WisdomChess,
} from './lib/wisdom_chess'
import { ILLEGAL_MOVE, getWisdomWindow, withWasmObjects } from './lib/wisdom_chess'
import { wasmEnums } from './test/wasm_enums'
import { press } from './test/press'

const createMockGame = (): Game =>
    ({
        getGameStatus: vi.fn(() => wasmEnums.Playing),
        getMoveStatus: vi.fn(() => 'White to move'),
        getGameOverStatus: vi.fn(() => ''),
        getCurrentTurn: vi.fn(() => wasmEnums.White),
        getInCheck: vi.fn(() => false),
        getGameId: vi.fn(() => 0),
        getPieceList: vi.fn(() => ({
            length: 0,
            pieceAt: vi.fn(() => null),
        })),
        makeHumanMove: vi.fn(() => 0),
        makeComputerMove: vi.fn(),
        needsPawnPromotion: vi.fn(() => false),
        getPlayerOfColor: vi.fn(() => wasmEnums.Human),
        setSettings: vi.fn(),
        setHumanDrawStatus: vi.fn(),
        setComputerDrawStatus: vi.fn(),
    }) as unknown as Game

const createMockGameModel = (): GameModel =>
    ({
        startNewGame: vi.fn(() => createMockGame()),
        getCurrentGameSettings: vi.fn(() => ({
            whitePlayer: wasmEnums.Human,
            blackPlayer: wasmEnums.ChessEngine,
            thinkingTime: 5,
            searchDepth: 4,
            debugLogging: false,
        })),
        getFirstHumanPlayerColor: vi.fn(() => wasmEnums.White),
        getSecondHumanPlayerColor: vi.fn(() => wasmEnums.NoColor),
        getMinThinkingTime: vi.fn(() => 1),
        getMaxThinkingTime: vi.fn(() => 30),
        getMinSearchDepth: vi.fn(() => 1),
        getMaxSearchDepth: vi.fn(() => 8),
        setCurrentGameSettings: vi.fn(),
        notifyHumanMove: vi.fn(),
        notifyComputerMove: vi.fn(),
        sendPause: vi.fn(),
        sendUnpause: vi.fn(),
    }) as unknown as GameModel

const createMockWisdomChess = (): WisdomChess =>
    ({
        ...wasmEnums,
        GameSettings: vi.fn(function (this: GameSettings) {
            this.whitePlayer = wasmEnums.Human
            this.blackPlayer = wasmEnums.ChessEngine
            this.thinkingTime = 5
            this.searchDepth = 4
            this.debugLogging = false
        }),
        destroy: vi.fn(),
    }) as unknown as WisdomChess

type MockPiece = { id: number; color: PieceColor; piece: PieceType; square: string }

// Has the game report these pieces from now on.
const setPieces = (game: Game, pieces: MockPiece[]) => {
    const list = pieces.map(({ id, color, piece, square }) => ({
        id,
        color,
        piece,
        row: 8 - Number(square[1]),
        col: square.charCodeAt(0) - 'a'.charCodeAt(0),
    }))
    vi.mocked(game.getPieceList).mockReturnValue({
        length: list.length,
        pieceAt: vi.fn((index: number) => list[index]),
    } as unknown as ReturnType<Game['getPieceList']>)
}

const whitePawnOn = (square: string): MockPiece => ({
    id: 1,
    color: wasmEnums.White,
    piece: wasmEnums.Pawn,
    square,
})

const byText = (text: string, selector = '*') => {
    const found = Array.from(document.querySelectorAll(selector)).find(
        element => element.textContent === text && element.children.length === 0,
    )
    if (!found) {
        throw new Error(`no element with the text ${text}`)
    }
    return found
}
const queryText = (text: string) => document.body.textContent!.includes(text)
const square = (name: string) => document.querySelector(`.square[data-square="${name}"]`)!

let app: App | null = null
const renderApp = () => {
    app = new App(document.body)
    return app
}

afterEach(() => {
    app?.destroy()
    app = null
})

describe('App', () => {
    let mockGame: Game
    let mockGameModel: GameModel
    let mockWisdomChess: WisdomChess

    beforeEach(() => {
        mockGame = createMockGame()
        mockGameModel = createMockGameModel()
        mockWisdomChess = createMockWisdomChess()

        const wisdomWindow = getWisdomWindow()
        wisdomWindow.wisdomChessWeb = mockWisdomChess
        wisdomWindow.wisdomChessGameModel = mockGameModel
        wisdomWindow.wisdomChessCurrentGame = mockGame
        wisdomWindow.setReceiveWorkerMessageCallback = vi.fn()
        wisdomWindow.receiveWorkerMessage = vi.fn()
    })

    it('renders the chess board', () => {
        renderApp()

        expect(document.querySelector('.board')).not.toBeNull()
        expect(document.querySelectorAll('.board .square')).toHaveLength(64)
    })

    it('renders the top menu with buttons', () => {
        renderApp()

        expect(queryText('New Game')).toBe(true)
        expect(queryText('Settings')).toBe(true)
        expect(queryText('About')).toBe(true)
    })

    it('renders the status bar', () => {
        renderApp()

        const statusBar = document.querySelector('.status-bar')
        expect(statusBar).not.toBeNull()
        expect(statusBar!.textContent).toMatch(/to move/)
    })

    it('opens settings modal when Settings button is clicked', () => {
        renderApp()

        press(byText('Settings', 'a'))

        expect(queryText('White Player')).toBe(true)
        expect(queryText('Black Player')).toBe(true)
    })

    it('closes settings modal when Cancel is clicked', () => {
        renderApp()

        press(byText('Settings', 'a'))
        expect(queryText('White Player')).toBe(true)

        press(byText('Cancel', 'button'))

        expect(queryText('White Player')).toBe(false)
    })

    it('opens about modal when About button is clicked', () => {
        renderApp()

        press(byText('About', 'a'))

        expect(queryText('About Wisdom Chess')).toBe(true)
    })

    it('opens new game modal when New Game button is clicked', () => {
        renderApp()

        press(byText('New Game', 'a'))

        expect(queryText('Start a new Game?')).toBe(true)
    })

    it('asks about a draw again after a new game is started', () => {
        const createDrawnGame = (): Game => {
            const game = createMockGame()
            vi.mocked(game.getGameStatus).mockReturnValue(
                mockWisdomChess.ThreefoldRepetitionReached,
            )
            return game
        }
        const wisdomWindow = getWisdomWindow()
        wisdomWindow.wisdomChessCurrentGame = createDrawnGame()
        vi.mocked(mockGameModel.startNewGame).mockImplementation(createDrawnGame)

        renderApp()

        expect(queryText('Third Repetition Reached')).toBe(true)
        press(byText('No', 'button'))
        expect(queryText('Third Repetition Reached')).toBe(false)

        press(byText('New Game', 'a'))
        press(byText('Start New Game', 'button'))

        expect(queryText('Third Repetition Reached')).toBe(true)
    })

    it('reports the answer to a threefold repetition draw with the draw type', () => {
        vi.mocked(mockGame.getGameStatus).mockReturnValue(
            mockWisdomChess.ThreefoldRepetitionReached,
        )

        renderApp()
        press(byText('Yes', 'button'))

        expect(mockWisdomChess.ThreefoldRepetition).toBeDefined()
        expect(mockGame.setHumanDrawStatus).toHaveBeenCalledWith(
            mockWisdomChess.ThreefoldRepetition,
            mockWisdomChess.White,
            true,
        )
    })

    it('reports the answer to a fifty move draw with the draw type', () => {
        vi.mocked(mockGame.getGameStatus).mockReturnValue(
            mockWisdomChess.FiftyMovesWithoutProgressReached,
        )

        renderApp()
        press(byText('No', 'button'))

        expect(mockGame.setHumanDrawStatus).toHaveBeenCalledWith(
            mockWisdomChess.FiftyMovesWithoutProgress,
            mockWisdomChess.White,
            false,
        )
    })

    it('shows the overlay behind a draw dialog', () => {
        vi.mocked(mockGame.getGameStatus).mockReturnValue(
            mockWisdomChess.ThreefoldRepetitionReached,
        )

        renderApp()

        expect(document.querySelector('.modal-overlay')).not.toBeNull()
    })

    it('pauses the game when a modal is open', () => {
        renderApp()

        press(byText('About', 'a'))

        expect(mockGameModel.sendPause).toHaveBeenCalled()
    })

    it('unpauses the game when all modals are closed', () => {
        renderApp()

        press(byText('About', 'a'))
        expect(mockGameModel.sendPause).toHaveBeenCalled()
        vi.mocked(mockGameModel.sendUnpause).mockClear()

        press(byText('OK', 'button'))

        expect(mockGameModel.sendUnpause).toHaveBeenCalled()
    })

    it('does not pause the game for a draw dialog', () => {
        vi.mocked(mockGame.getGameStatus).mockReturnValue(
            mockWisdomChess.ThreefoldRepetitionReached,
        )

        renderApp()

        expect(mockGameModel.sendPause).not.toHaveBeenCalled()
    })

    it('bootstraps state from engine on mount', () => {
        renderApp()

        expect(mockGame.getGameStatus).toHaveBeenCalled()
        expect(mockGame.getMoveStatus).toHaveBeenCalled()
        expect(mockGame.getGameOverStatus).toHaveBeenCalled()
    })

    it('registers worker message callback on mount', () => {
        const wisdomWindow = getWisdomWindow()
        const setCallbackSpy = vi.fn()
        wisdomWindow.setReceiveWorkerMessageCallback = setCallbackSpy

        renderApp()

        expect(setCallbackSpy).toHaveBeenCalled()
        expect(typeof setCallbackSpy.mock.calls[0][0]).toBe('function')
    })
})

describe('Engine interface', () => {
    let mockGame: Game
    let mockGameModel: GameModel
    let mockWisdomChess: WisdomChess
    let wisdomWindow: WisdomWindow

    beforeEach(() => {
        mockGame = createMockGame()
        mockGameModel = createMockGameModel()
        mockWisdomChess = createMockWisdomChess()

        wisdomWindow = getWisdomWindow()
        wisdomWindow.wisdomChessWeb = mockWisdomChess
        wisdomWindow.wisdomChessGameModel = mockGameModel
        wisdomWindow.wisdomChessCurrentGame = mockGame
        wisdomWindow.setReceiveWorkerMessageCallback = vi.fn()
        wisdomWindow.receiveWorkerMessage = vi.fn()
    })

    const workerCallback = (): ReceiveWorkerMessageCallback =>
        vi.mocked(wisdomWindow.setReceiveWorkerMessageCallback).mock.calls[0][0]

    it('reads the settings when the settings dialog opens and frees them', () => {
        const wasmSettings = {
            whitePlayer: wasmEnums.Human,
            blackPlayer: wasmEnums.ChessEngine,
            thinkingTime: 5,
            searchDepth: 4,
            debugLogging: false,
        } as unknown as GameSettings
        vi.mocked(mockGameModel.getCurrentGameSettings).mockReturnValue(wasmSettings)

        renderApp()
        press(byText('About', 'a'))
        expect(mockGameModel.getCurrentGameSettings).not.toHaveBeenCalled()

        press(byText('Settings', 'a'))
        expect(mockGameModel.getCurrentGameSettings).toHaveBeenCalledTimes(1)
        expect(mockWisdomChess.destroy).toHaveBeenCalledWith(wasmSettings)
    })

    it('makes a human move from square names and notifies the engine', () => {
        setPieces(mockGame, [whitePawnOn('e2')])
        vi.mocked(mockGame.makeHumanMove).mockReturnValue(1234)

        renderApp()
        press(document.querySelector('.piece.e2')!)
        press(square('e4'))

        expect(mockGame.makeHumanMove).toHaveBeenCalledWith('e2', 'e4', mockWisdomChess.Queen)
        expect(mockGameModel.notifyHumanMove).toHaveBeenCalledWith(1234)
    })

    it('does not notify the engine about an illegal human move', () => {
        setPieces(mockGame, [whitePawnOn('e2')])
        vi.mocked(mockGame.makeHumanMove).mockReturnValue(ILLEGAL_MOVE)

        renderApp()
        press(document.querySelector('.piece.e2')!)
        press(square('e4'))

        expect(mockGame.makeHumanMove).toHaveBeenCalled()
        expect(mockGameModel.notifyHumanMove).not.toHaveBeenCalled()
    })

    it('asks for a promotion piece before making the move', () => {
        setPieces(mockGame, [whitePawnOn('e2')])
        vi.mocked(mockGame.needsPawnPromotion).mockReturnValue(true)

        renderApp()
        press(document.querySelector('.piece.e2')!)
        press(square('e4'))

        expect(mockGame.needsPawnPromotion).toHaveBeenCalledWith('e2', 'e4')
        expect(mockGame.makeHumanMove).not.toHaveBeenCalled()
    })

    it('closes the promotion dialog once the piece is chosen', () => {
        setPieces(mockGame, [whitePawnOn('e2')])
        vi.mocked(mockGame.needsPawnPromotion).mockReturnValue(true)

        renderApp()
        press(document.querySelector('.piece.e2')!)
        press(square('e4'))
        const queen = () => document.querySelector('.pawn-promotion-dialog__piece')!
        press(queen())
        press(queen())

        expect(mockGame.makeHumanMove).toHaveBeenCalledWith('e2', 'e4', mockWisdomChess.Queen)
        expect(document.querySelector('.pawn-promotion-dialog')).toBeNull()
    })

    it('clears the selected square after a click move', () => {
        setPieces(mockGame, [whitePawnOn('e2')])

        renderApp()
        press(document.querySelector('.piece.e2')!)
        expect(document.querySelector('.piece.e2.focused')).not.toBeNull()
        press(square('e4'))

        expect(document.querySelector('.focused')).toBeNull()
    })

    it('passes a computer move to the game as text', () => {
        renderApp()

        workerCallback()('computerMoved', 0, 'e2 e4')

        expect(mockGame.makeComputerMove).toHaveBeenCalledWith('e2 e4')
    })

    it('ignores a computer move from an earlier game', () => {
        renderApp()

        workerCallback()('computerMoved', 7, 'e2 e4')

        expect(mockGame.makeComputerMove).not.toHaveBeenCalled()
    })

    it('drops a throttled search request when the app is destroyed', () => {
        vi.useFakeTimers()
        try {
            const app = renderApp()
            const onMessage = workerCallback()
            onMessage('computerMoved', 0, 'e2 e4')
            onMessage('computerMoved', 0, 'e7 e5')
            expect(mockGameModel.notifyComputerMove).toHaveBeenCalledTimes(1)

            app.destroy()
            vi.advanceTimersByTime(1000)

            expect(mockGameModel.notifyComputerMove).toHaveBeenCalledTimes(1)
        } finally {
            vi.useRealTimers()
        }
    })

    it('frees the settings object built when settings are applied', () => {
        renderApp()

        press(byText('Settings', 'a'))
        press(byText('Apply', 'button'))

        const wasmSettings = vi.mocked(mockWisdomChess.GameSettings).mock.instances[0]
        expect(mockGameModel.setCurrentGameSettings).toHaveBeenCalledWith(wasmSettings)
        expect(mockWisdomChess.destroy).toHaveBeenCalledWith(wasmSettings)
    })

    it('applies the choices made in the settings dialog', () => {
        renderApp()

        press(byText('Settings', 'a'))
        press(document.querySelector('input[name="whitePlayer"][value="computer"]')!)
        press(document.querySelector('input[name="blackPlayer"][value="human"]')!)
        press(document.querySelector('input[name="debugLogging"]')!)
        press(document.querySelector('input[name="flipped"]')!)
        press(byText('Apply', 'button'))

        const wasmSettings = vi.mocked(mockWisdomChess.GameSettings).mock.instances[0]
        expect(wasmSettings.whitePlayer).toBe(mockWisdomChess.ChessEngine)
        expect(wasmSettings.blackPlayer).toBe(mockWisdomChess.Human)
        expect(wasmSettings.debugLogging).toBe(true)
        expect(document.querySelector('.board.flipped')).not.toBeNull()
    })

    it('discards the choices of a cancelled settings dialog', () => {
        renderApp()

        press(byText('Settings', 'a'))
        press(document.querySelector('input[name="flipped"]')!)
        press(byText('Cancel', 'button'))
        press(byText('Settings', 'a'))

        const flipped = document.querySelector<HTMLInputElement>('input[name="flipped"]')!
        expect(flipped.checked).toBe(false)
        expect(document.querySelector('.board.flipped')).toBeNull()
    })
})

describe('Board input', () => {
    const SQUARE = 40

    let mockGame: Game
    let mockWisdomChess: WisdomChess
    let wisdomWindow: WisdomWindow
    let board: HTMLElement

    beforeEach(() => {
        mockGame = createMockGame()
        mockWisdomChess = createMockWisdomChess()

        wisdomWindow = getWisdomWindow()
        wisdomWindow.wisdomChessWeb = mockWisdomChess
        wisdomWindow.wisdomChessGameModel = createMockGameModel()
        wisdomWindow.wisdomChessCurrentGame = mockGame
        wisdomWindow.setReceiveWorkerMessageCallback = vi.fn()
        wisdomWindow.receiveWorkerMessage = vi.fn()

        renderApp()
        // jsdom has no layout: give the board a size, as drag.test.ts does.
        board = document.querySelector<HTMLElement>('.board')!
        board.getBoundingClientRect = () => new DOMRect(0, 0, SQUARE * 8, SQUARE * 8)
        board.setPointerCapture = vi.fn()
    })

    const centerOf = (name: string) => ({
        clientX: (name.charCodeAt(0) - 'a'.charCodeAt(0)) * SQUARE + SQUARE / 2,
        clientY: (8 - Number(name[1])) * SQUARE + SQUARE / 2,
    })

    const pointer = (target: Element, type: string, at: string) =>
        target.dispatchEvent(
            new PointerEvent(type, {
                bubbles: true,
                isPrimary: true,
                pointerId: 1,
                pointerType: 'touch',
                button: 0,
                ...centerOf(at),
            }),
        )

    const startDrag = (piece: Element, from: string, to: string) => {
        pointer(piece.firstElementChild!, 'pointerdown', from)
        pointer(board, 'pointermove', to)
    }

    const showPieces = (pieces: MockPiece[]) => {
        setPieces(mockGame, pieces)
        vi.mocked(wisdomWindow.setReceiveWorkerMessageCallback).mock.calls[0][0](
            'computerDrawStatusUpdated',
            0,
            JSON.stringify({ draw_type: 0, color: 0, accepted: false }),
        )
    }

    it('makes a move by dragging a piece', () => {
        showPieces([whitePawnOn('e2')])
        const pawn = document.querySelector('.piece.e2')!
        vi.mocked(mockGame.makeHumanMove).mockImplementation(() => {
            setPieces(mockGame, [whitePawnOn('e4')])
            return 1234
        })

        startDrag(pawn, 'e2', 'e4')
        pointer(board, 'pointerup', 'e4')

        expect(mockGame.makeHumanMove).toHaveBeenCalledWith('e2', 'e4', mockWisdomChess.Queen)
        expect(document.querySelector('.piece.e4')).toBe(pawn)
        expect(pawn.classList.contains('dragging')).toBe(false)
    })

    it('opens the promotion dialog for a drop that needs one', () => {
        showPieces([whitePawnOn('e7')])
        vi.mocked(mockGame.needsPawnPromotion).mockReturnValue(true)
        const pawn = document.querySelector('.piece.e7')!

        startDrag(pawn, 'e7', 'e8')
        pointer(board, 'pointerup', 'e8')

        expect(mockGame.makeHumanMove).not.toHaveBeenCalled()
        expect(document.querySelector('.pawn-promotion-dialog.e8')).not.toBeNull()
        expect(pawn.classList.contains('e7')).toBe(true)
    })

    it('keeps the dragging class through a render during a drag', () => {
        showPieces([whitePawnOn('e2')])
        const pawn = document.querySelector('.piece.e2')!

        startDrag(pawn, 'e2', 'e4')
        showPieces([whitePawnOn('e2')])

        expect(pawn.classList.contains('dragging')).toBe(true)
    })

    it('does not pass a press on the promotion dialog to the board', () => {
        showPieces([whitePawnOn('e7')])
        vi.mocked(mockGame.needsPawnPromotion).mockReturnValue(true)
        press(document.querySelector('.piece.e7')!)
        press(square('e8'))
        expect(mockGame.needsPawnPromotion).toHaveBeenCalledTimes(1)

        // The dialog covers e8 to e5; e6 under it is an empty square.
        const choice = document.querySelectorAll('.pawn-promotion-dialog__piece')[2]
        pointer(choice, 'pointerdown', 'e6')
        pointer(choice, 'pointerup', 'e6')

        expect(mockGame.needsPawnPromotion).toHaveBeenCalledTimes(1)
        expect(document.querySelector('.pawn-promotion-dialog.e8')).not.toBeNull()
    })

    it('does not drag a piece the computer plays', () => {
        showPieces([whitePawnOn('e2')])
        vi.mocked(mockGame.getPlayerOfColor).mockReturnValue(wasmEnums.ChessEngine)
        const pawn = document.querySelector('.piece.e2')!

        startDrag(pawn, 'e2', 'e4')
        pointer(board, 'pointerup', 'e4')

        expect(pawn.classList.contains('dragging')).toBe(false)
        expect(mockGame.makeHumanMove).not.toHaveBeenCalled()
    })
})

describe('withWasmObjects', () => {
    let mockWisdomChess: WisdomChess

    beforeEach(() => {
        mockWisdomChess = createMockWisdomChess()
        const wisdomWindow = getWisdomWindow()
        wisdomWindow.wisdomChessWeb = mockWisdomChess
    })

    it('frees objects added while the callback runs and returns its result', () => {
        const owned: WasmObject[] = []
        const first = {} as WasmObject
        const second = {} as WasmObject

        const result = withWasmObjects(owned, () => {
            owned.push(first)
            owned.push(second)
            return 42
        })

        expect(result).toBe(42)
        expect(mockWisdomChess.destroy).toHaveBeenCalledWith(first)
        expect(mockWisdomChess.destroy).toHaveBeenCalledWith(second)
    })

    it('frees objects when the callback throws', () => {
        const object = {} as WasmObject

        expect(() =>
            withWasmObjects([object], () => {
                throw new Error('failed')
            }),
        ).toThrow('failed')

        expect(mockWisdomChess.destroy).toHaveBeenCalledWith(object)
    })
})
