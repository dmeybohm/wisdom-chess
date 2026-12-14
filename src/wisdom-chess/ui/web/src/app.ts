import { h } from './dom'
import { Board } from './board'
import { attachBoardDrag } from './drag'
import { StatusBar } from './status_bar'
import { TopMenu } from './top_menu'
import { CloseDialog, openModal } from './modal'
import { openSettingsModal } from './settings_modal'
import { openDrawDialog } from './draw_dialog'
import { openAboutModal } from './about_modal'
import { throttle } from './throttle'
import { Action, EngineSnapshot, GameState, initialState, reducer } from './reducer'
import {
    ChessEngineEventType,
    DrawByRepetitionType,
    Game,
    GameStatus,
    ILLEGAL_MOVE,
    PieceColor,
    PieceType,
    WebGameSettings,
    WisdomChess,
    getCurrentGame,
    getCurrentGameSettings,
    getGameModel,
    getPieces,
    getSettingsLimits,
    getWisdomWindow,
    startNewGame as startNewGameEngine,
    withWasmObjects,
} from './lib/wisdom_chess'
import './App.css'

function snapshotFromEngine(game: Game): EngineSnapshot {
    const WC = WisdomChess()
    return {
        pieces: getPieces(game),
        currentTurn: game.getCurrentTurn(),
        inCheck: game.getInCheck(),
        gameStatus: game.getGameStatus(),
        moveStatus: game.getMoveStatus(),
        gameOverStatus: game.getGameOverStatus(),
        hasHumanPlayer: getGameModel().getFirstHumanPlayerColor() !== WC.NoColor,
    }
}

function drawOfferFor(gameStatus: GameStatus) {
    const WC = WisdomChess()
    switch (gameStatus) {
        case WC.ThreefoldRepetitionReached:
            return {
                drawType: WC.ThreefoldRepetition,
                title: 'Third Repetition Reached',
                message:
                    'The same position was reached three times. Either player can declare a draw now.',
            }
        case WC.FiftyMovesWithoutProgressReached:
            return {
                drawType: WC.FiftyMovesWithoutProgress,
                title: 'Fifty Moves Without Progress',
                message:
                    'Fifty moves without any capture or pawn movement. Either player can declare a draw now.',
            }
        default:
            return null
    }
}

// Opens or closes a dialog to match `open`, and returns its close function.
function reconcile(
    open: boolean,
    current: CloseDialog | null,
    show: () => CloseDialog,
): CloseDialog | null {
    if (open && !current) {
        return show()
    }
    if (!open && current) {
        current()
        return null
    }
    return current
}

/**
 * The game's page: it keeps the view's state, passes input to the engine,
 * and updates the page after each change.
 */
export class App {
    readonly element = h('div', { className: 'App' })

    private game: Game = getCurrentGame()
    private state: GameState
    private flipped = false
    private showNewGame = false
    private settings: WebGameSettings | null = null
    private showAbout = false
    private answeredDraws: DrawByRepetitionType[] = []
    private paused: boolean | null = null

    private newGameDialog: CloseDialog | null = null
    private settingsDialog: CloseDialog | null = null
    private aboutDialog: CloseDialog | null = null
    private drawDialog: { drawType: DrawByRepetitionType; close: CloseDialog } | null = null

    private readonly board: Board
    private readonly statusBar = new StatusBar()
    private readonly topMenu: TopMenu
    private readonly detachDrag: () => void
    private readonly throttledComputerMove = throttle(
        () => getGameModel().notifyComputerMove(),
        250,
    )

    constructor(root: HTMLElement) {
        this.state = initialState(snapshotFromEngine(this.game))

        this.topMenu = new TopMenu({
            newGameClicked: () => {
                this.showNewGame = true
                this.render()
            },
            settingsClicked: () => {
                this.settings = getCurrentGameSettings()
                this.render()
            },
            aboutClicked: () => {
                this.showAbout = true
                this.render()
            },
        })
        this.board = new Board(piece => this.handlePromote(piece))
        this.element.append(
            this.topMenu.element,
            h('div', { className: 'container' }, this.board.element, this.statusBar.element),
        )

        this.detachDrag = attachBoardDrag({
            board: this.board.element,
            isFlipped: () => this.flipped,
            canDrag: square => this.canDrag(square),
            onDrop: (src, dst) => this.applyHumanMove(src, dst),
            onClick: square => this.handleSquareClick(square),
            onDragOver: square => this.board.setDragOver(square),
        })

        getWisdomWindow().setReceiveWorkerMessageCallback((type, gameId, message) =>
            this.receiveWorkerMessage(type, gameId, message),
        )

        root.append(this.element)
        this.render()
    }

    destroy() {
        this.throttledComputerMove.cancel()
        getWisdomWindow().setReceiveWorkerMessageCallback(() => {})
        this.detachDrag()
        this.topMenu.destroy()
        this.element.remove()
    }

    private dispatch(action: Action) {
        this.state = reducer(this.state, action)
    }

    private sync() {
        this.dispatch({ type: 'SYNC', snapshot: snapshotFromEngine(this.game) })
    }

    private receiveWorkerMessage(type: ChessEngineEventType, gameId: number, message: string) {
        const game = this.game

        // Reject stale moves from previous games
        if (gameId !== game.getGameId()) {
            console.debug('Ignoring message from old game:', gameId, 'current:', game.getGameId())
            return
        }

        switch (type) {
            case 'computerMoved': {
                game.makeComputerMove(message)
                this.throttledComputerMove()
                break
            }
            case 'computerDrawStatusUpdated': {
                const params = JSON.parse(message) as {
                    draw_type: DrawByRepetitionType
                    color: PieceColor
                    accepted: boolean
                }
                game.setComputerDrawStatus(params.draw_type, params.color, params.accepted)
                break
            }
            default: {
                console.error('Unknown message type', type)
                return
            }
        }
        this.sync()
        this.render()
    }

    private pieceAt(square: string) {
        return this.state.pieces.find(piece => piece.position === square)
    }

    private canDrag(square: string) {
        const piece = this.pieceAt(square)
        return (
            piece !== undefined &&
            piece.color === this.state.currentTurn &&
            this.game.getPlayerOfColor(piece.color) === WisdomChess().Human
        )
    }

    // Makes the move, or asks for the piece a pawn becomes first. Returns
    // whether the move was made.
    private applyHumanMove(src: string, dst: string, promote?: PieceType): boolean {
        if (!src) {
            return false
        }

        if (this.game.needsPawnPromotion(src, dst) && !promote) {
            this.dispatch({ type: 'REQUEST_PROMOTION', src, dst })
            this.render()
            return false
        }

        const move = this.game.makeHumanMove(src, dst, promote ?? WisdomChess().Queen)
        if (move !== ILLEGAL_MOVE) {
            getGameModel().notifyHumanMove(move)
        }
        this.dispatch({ type: 'CLEAR_FOCUS' })
        this.sync()
        this.render()
        return move !== ILLEGAL_MOVE
    }

    private handleSquareClick(square: string) {
        if (this.pieceAt(square)) {
            this.handlePieceClick(square)
        } else {
            this.applyHumanMove(this.state.focusedSquare, square)
        }
    }

    private handlePieceClick(dst: string) {
        const { state } = this
        const wisdomChess = WisdomChess()
        if (state.gameStatus !== wisdomChess.Playing) {
            return
        }

        if (state.focusedSquare === '') {
            const srcPiece = this.pieceAt(dst)!
            if (this.game.getPlayerOfColor(srcPiece.color) === wisdomChess.Human) {
                this.dispatch({ type: 'FOCUS', square: dst })
                this.render()
            }
            return
        }

        if (state.focusedSquare === dst) {
            this.dispatch({ type: 'CLEAR_FOCUS' })
            this.render()
            return
        }

        // If same-color piece, switch focus; otherwise try move
        const dstPiece = this.pieceAt(dst)
        const srcPiece = this.pieceAt(state.focusedSquare)
        if (!dstPiece || !srcPiece || srcPiece.color === dstPiece.color) {
            this.dispatch({ type: 'FOCUS', square: dst })
            this.render()
            return
        }

        this.applyHumanMove(state.focusedSquare, dst)
    }

    private handlePromote(pieceType: PieceType) {
        const { focusedSquare, pawnPromotionDialogSquare } = this.state
        if (!focusedSquare || !pawnPromotionDialogSquare) {
            return
        }
        this.applyHumanMove(focusedSquare, pawnPromotionDialogSquare, pieceType)
    }

    private handleApplySettings(gameSettings: WebGameSettings, flipped: boolean) {
        this.settings = null
        this.flipped = flipped

        const wasmGameSettings = new (WisdomChess().GameSettings)()
        withWasmObjects([wasmGameSettings], () => {
            wasmGameSettings.whitePlayer = gameSettings.whitePlayer
            wasmGameSettings.blackPlayer = gameSettings.blackPlayer
            wasmGameSettings.thinkingTime = gameSettings.thinkingTime
            wasmGameSettings.searchDepth = gameSettings.searchDepth
            wasmGameSettings.debugLogging = gameSettings.debugLogging

            getGameModel().setCurrentGameSettings(wasmGameSettings)
            this.game.setSettings(wasmGameSettings)
        })

        this.sync()
        this.render()
    }

    private startNewGame() {
        this.throttledComputerMove.cancel()
        this.game = startNewGameEngine()

        this.dispatch({ type: 'CLEAR_FOCUS' })
        this.sync()
        this.answeredDraws = []
        this.showNewGame = false
        this.render()
    }

    private answerDraw(drawType: DrawByRepetitionType, accepted: boolean) {
        const model = getGameModel()
        const noColor = WisdomChess().NoColor
        this.answeredDraws = [...this.answeredDraws, drawType]

        const first = model.getFirstHumanPlayerColor()
        const second = model.getSecondHumanPlayerColor()
        if (first !== noColor) {
            this.game.setHumanDrawStatus(drawType, first, accepted)
            if (second !== noColor) {
                this.game.setHumanDrawStatus(drawType, second, accepted)
            }
            this.sync()
        }
        this.render()
    }

    private render() {
        const { state } = this

        this.board.update({
            pieces: state.pieces,
            focusedSquare: state.focusedSquare,
            flipped: this.flipped,
            pawnPromotionDialogSquare: state.pawnPromotionDialogSquare,
            currentTurn: state.currentTurn,
        })
        this.statusBar.update(state)
        this.renderDialogs()

        const anyModalOpen = this.showAbout || this.showNewGame || this.settings !== null
        if (anyModalOpen !== this.paused) {
            this.paused = anyModalOpen
            if (anyModalOpen) getGameModel().sendPause()
            else getGameModel().sendUnpause()
        }
    }

    private renderDialogs() {
        const parent = this.element

        this.newGameDialog = reconcile(this.showNewGame, this.newGameDialog, () =>
            openModal(
                parent,
                h('h1', null, 'New Game'),
                h('p', null, 'Start a new Game?'),
                h(
                    'div',
                    { className: 'buttons' },
                    h(
                        'button',
                        {
                            type: 'button',
                            className: 'btn-highlight',
                            onclick: () => this.startNewGame(),
                        },
                        'Start New Game',
                    ),
                    h(
                        'button',
                        {
                            type: 'button',
                            onclick: () => {
                                this.showNewGame = false
                                this.render()
                            },
                        },
                        'Cancel',
                    ),
                ),
            ),
        )

        const settings = this.settings
        this.settingsDialog = reconcile(settings !== null, this.settingsDialog, () =>
            openSettingsModal(parent, {
                flipped: this.flipped,
                settings: settings!,
                limits: getSettingsLimits(),
                onApply: (newSettings, flipped) => this.handleApplySettings(newSettings, flipped),
                onDismiss: () => {
                    this.settings = null
                    this.render()
                },
            }),
        )

        this.aboutDialog = reconcile(this.showAbout, this.aboutDialog, () =>
            openAboutModal(parent, () => {
                this.showAbout = false
                this.render()
            }),
        )

        const offer = this.state.hasHumanPlayer ? drawOfferFor(this.state.gameStatus) : null
        const wanted = offer && !this.answeredDraws.includes(offer.drawType) ? offer : null
        if (this.drawDialog && this.drawDialog.drawType !== wanted?.drawType) {
            this.drawDialog.close()
            this.drawDialog = null
        }
        if (wanted && !this.drawDialog) {
            this.drawDialog = {
                drawType: wanted.drawType,
                close: openDrawDialog(parent, {
                    title: wanted.title,
                    message: wanted.message,
                    onAccepted: () => this.answerDraw(wanted.drawType, true),
                    onDeclined: () => this.answerDraw(wanted.drawType, false),
                }),
            }
        }
    }
}
