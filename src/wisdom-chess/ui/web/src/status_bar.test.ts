import { describe, it, expect, beforeEach } from 'vitest'
import { StatusBar, StatusBarProps } from './status_bar'
import { getWisdomWindow, type WisdomChess } from './lib/wisdom_chess'
import { wasmEnums } from './test/wasm_enums'

describe('StatusBar', () => {
    beforeEach(() => {
        getWisdomWindow().wisdomChessWeb = wasmEnums as unknown as WisdomChess
    })

    const renderStatusBar = (props: Partial<StatusBarProps> = {}) => {
        const statusBar = new StatusBar()
        statusBar.update({
            currentTurn: wasmEnums.White,
            inCheck: false,
            moveStatus: '',
            gameOverStatus: '',
            ...props,
        })
        return statusBar.element
    }

    it('shows whose turn it is with the color in bold', () => {
        const container = renderStatusBar({ currentTurn: wasmEnums.Black })

        expect(container.querySelector('strong')?.textContent).toBe('Black')
        expect(container.textContent).toContain('Black to move')
    })

    it('renders every bold part of the game over status', () => {
        const container = renderStatusBar({
            gameOverStatus:
                '<strong>Stalemate</strong> - No legal moves for <strong>White</strong>',
        })

        const bold = Array.from(container.querySelectorAll('strong')).map(e => e.textContent)
        expect(bold).toEqual(['Stalemate', 'White'])
        expect(container.textContent).toContain('Stalemate - No legal moves for White')
        expect(container.textContent).not.toContain('<strong>')
    })

    it('does not read the engine text as markup', () => {
        const container = renderStatusBar({
            gameOverStatus: '<strong>Draw</strong> <img src="x">',
        })

        expect(container.querySelector('img')).toBeNull()
        expect(container.textContent).toContain('<img src="x">')
    })

    it('adds check to the move status', () => {
        const container = renderStatusBar({ inCheck: true, moveStatus: 'Illegal move' })

        expect(container.textContent).toContain('Illegal move - Check!')
    })

    it('does not report check once the game is over', () => {
        const container = renderStatusBar({
            inCheck: true,
            gameOverStatus: '<strong>Checkmate</strong> - Black wins the game.',
        })

        expect(container.textContent).not.toContain('Check!')
    })
})
