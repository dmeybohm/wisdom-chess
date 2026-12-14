import { describe, it, expect } from 'vitest'
import { div, input, p, strong } from './dom'

describe('element functions', () => {
    it('assigns a first argument of properties', () => {
        const element = input({ type: 'checkbox', name: 'flipped', checked: true })

        expect(element).toBeInstanceOf(HTMLInputElement)
        expect(element.type).toBe('checkbox')
        expect(element.name).toBe('flipped')
        expect(element.checked).toBe(true)
    })

    it('appends a first argument of text as a child', () => {
        const element = p('Start a new Game?')

        expect(element.textContent).toBe('Start a new Game?')
        expect(element.attributes).toHaveLength(0)
    })

    it('appends a first argument of a node as a child', () => {
        const element = div(strong('White'), ' to move')

        expect(element.innerHTML).toBe('<strong>White</strong> to move')
    })

    it('appends the children after the properties', () => {
        const element = div({ className: 'buttons' }, 'a', p('b'))

        expect(element.className).toBe('buttons')
        expect(element.innerHTML).toBe('a<p>b</p>')
    })

    it('creates an empty element with no arguments', () => {
        const element = div()

        expect(element.outerHTML).toBe('<div></div>')
    })

    it('treats text as text, not markup', () => {
        expect(p('<img src="x">').querySelector('img')).toBeNull()
    })
})
