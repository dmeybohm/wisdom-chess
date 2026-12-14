import { button, div, form, h1, input, label } from './dom'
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
            label(
                input({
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
        return div(
            { className: 'player-options' },
            option(wisdomChess.Human, 'human', 'Human'),
            option(wisdomChess.ChessEngine, 'computer', 'Computer'),
        )
    }

    const thinkingTimeLabel = label(thinkingTimeText(settings.thinkingTime))
    const searchDepthLabel = label(searchDepthText(settings.searchDepth))

    const settingsForm = form(
        { className: 'settings' },
        div('White Player'),
        playerOptions('whitePlayer'),

        div('Black Player'),
        playerOptions('blackPlayer'),

        div('Flip Board'),
        div(
            { className: 'flip-board' },
            input({
                type: 'checkbox',
                name: 'flipped',
                checked: flipped,
                onchange: event => {
                    flipped = (event.target as HTMLInputElement).checked
                },
            }),
        ),

        div('Debug Logging'),
        div(
            { className: 'debug-logging' },
            input({
                type: 'checkbox',
                name: 'debugLogging',
                checked: settings.debugLogging,
                onchange: event => {
                    settings.debugLogging = (event.target as HTMLInputElement).checked
                },
            }),
        ),

        div('Thinking Time'),
        div(
            { className: 'thinking-time' },
            thinkingTimeLabel,
            input({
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

        div('Search Depth'),
        div(
            { className: 'search-depth' },
            searchDepthLabel,
            input({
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

        div(
            { className: 'buttons grid-columns-1-3' },
            button(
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
            button({ type: 'button', onclick: props.onDismiss }, 'Cancel'),
        ),
    )

    return openModal(parent, h1('Settings'), settingsForm)
}
