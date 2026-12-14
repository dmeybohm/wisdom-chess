import { h } from './dom'
import { CloseDialog, openModal } from './modal'
import { SettingsLimits, WebGameSettings, WebPlayer, WisdomChess } from './lib/wisdom_chess'
import './Settings.css'

export type SettingsModalProps = {
    flipped: boolean
    settings: WebGameSettings
    limits: SettingsLimits
    onApply: (newSettings: WebGameSettings, flipped: boolean) => void
    onDismiss: () => void
}

function thinkingTimeText(seconds: number) {
    return `0:${String(seconds).padStart(2, '0')}`
}

function searchDepthText(depth: number) {
    return `${depth} ${depth > 1 ? 'moves' : 'move'}`
}

/**
 * Edits a copy of the settings, and hands it to `onApply` when applied.
 */
export function openSettingsModal(parent: HTMLElement, props: SettingsModalProps): CloseDialog {
    const wisdomChess = WisdomChess()
    const settings = { ...props.settings }
    let flipped = props.flipped

    const playerOptions = (name: 'whitePlayer' | 'blackPlayer') => {
        const option = (player: WebPlayer, value: string, text: string) =>
            h(
                'label',
                null,
                h('input', {
                    name,
                    type: 'radio',
                    value,
                    checked: settings[name] === player,
                    onchange: () => {
                        settings[name] = player
                    },
                }),
                text,
            )
        return h(
            'div',
            { className: 'player-options' },
            option(wisdomChess.Human, 'human', 'Human'),
            option(wisdomChess.ChessEngine, 'computer', 'Computer'),
        )
    }

    const thinkingTimeLabel = h('label', null, thinkingTimeText(settings.thinkingTime))
    const searchDepthLabel = h('label', null, searchDepthText(settings.searchDepth))

    const form = h(
        'form',
        { className: 'settings' },
        h('div', null, 'White Player'),
        playerOptions('whitePlayer'),

        h('div', null, 'Black Player'),
        playerOptions('blackPlayer'),

        h('div', null, 'Flip Board'),
        h(
            'div',
            { className: 'flip-board' },
            h('input', {
                type: 'checkbox',
                name: 'flipped',
                checked: flipped,
                onchange: event => {
                    flipped = (event.target as HTMLInputElement).checked
                },
            }),
        ),

        h('div', null, 'Debug Logging'),
        h(
            'div',
            { className: 'debug-logging' },
            h('input', {
                type: 'checkbox',
                name: 'debugLogging',
                checked: settings.debugLogging,
                onchange: event => {
                    settings.debugLogging = (event.target as HTMLInputElement).checked
                },
            }),
        ),

        h('div', null, 'Thinking Time'),
        h(
            'div',
            { className: 'thinking-time' },
            thinkingTimeLabel,
            h('input', {
                type: 'range',
                name: 'thinkingTime',
                min: String(props.limits.minThinkingTime),
                max: String(props.limits.maxThinkingTime),
                value: String(settings.thinkingTime),
                oninput: event => {
                    settings.thinkingTime = Number((event.target as HTMLInputElement).value)
                    thinkingTimeLabel.textContent = thinkingTimeText(settings.thinkingTime)
                },
            }),
        ),

        h('div', null, 'Search Depth'),
        h(
            'div',
            { className: 'search-depth' },
            searchDepthLabel,
            h('input', {
                type: 'range',
                name: 'searchDepth',
                min: String(props.limits.minSearchDepth),
                max: String(props.limits.maxSearchDepth),
                value: String(settings.searchDepth),
                oninput: event => {
                    settings.searchDepth = Number((event.target as HTMLInputElement).value)
                    searchDepthLabel.textContent = searchDepthText(settings.searchDepth)
                },
            }),
        ),

        h(
            'div',
            { className: 'buttons grid-columns-1-3' },
            h(
                'button',
                {
                    type: 'button',
                    className: 'btn-highlight',
                    onclick: event => {
                        event.preventDefault()
                        props.onApply({ ...settings }, flipped)
                    },
                },
                'Apply',
            ),
            h('button', { type: 'button', onclick: props.onDismiss }, 'Cancel'),
        ),
    )

    return openModal(parent, h('h1', null, 'Settings'), form)
}
