import { afterEach, describe, it, expect, vi } from 'vitest'
import { TopMenu } from './top_menu'
import { press } from './test/press'

describe('TopMenu', () => {
    let menu: TopMenu | null = null

    afterEach(() => {
        menu?.destroy()
        menu?.element.remove()
        menu = null
    })

    const renderMenu = () => {
        menu = new TopMenu({
            newGameClicked: vi.fn(),
            settingsClicked: vi.fn(),
            aboutClicked: vi.fn(),
        })
        document.body.append(menu.element)
        return menu
    }
    const isOpen = () => document.querySelector('.menu.is-open') !== null
    const toggle = () => document.querySelector('.wisdom-chess-logo.is-mobile')!

    it('opens and closes the mobile menu from the logo', () => {
        renderMenu()

        press(toggle())
        expect(isOpen()).toBe(true)
        press(toggle())
        expect(isOpen()).toBe(false)
    })

    it('closes the mobile menu on a click elsewhere', () => {
        renderMenu()

        press(toggle())
        press(document.body)

        expect(isOpen()).toBe(false)
    })

    it('stops listening to the document once destroyed', () => {
        renderMenu().destroy()

        press(toggle())
        press(document.body)

        expect(isOpen()).toBe(true)
    })
})
