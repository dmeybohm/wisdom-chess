type Tag = keyof HTMLElementTagNameMap
type Child = Node | string

/**
 * Creates an element of one tag. The first argument is either the element's
 * properties, assigned in order, or its first child.
 */
export interface ElementFunction<K extends Tag> {
    (props: Partial<HTMLElementTagNameMap[K]>, ...children: Child[]): HTMLElementTagNameMap[K]
    (...children: Child[]): HTMLElementTagNameMap[K]
}

function elementFunction<K extends Tag>(tag: K): ElementFunction<K> {
    return (first?: Partial<HTMLElementTagNameMap[K]> | Child, ...children: Child[]) => {
        const element = document.createElement(tag)
        if (typeof first === 'string' || first instanceof Node) {
            element.append(first)
        } else if (first) {
            Object.assign(element, first)
        }
        element.append(...children)
        return element
    }
}

export const a = elementFunction('a')
export const button = elementFunction('button')
export const div = elementFunction('div')
export const form = elementFunction('form')
export const h1 = elementFunction('h1')
export const img = elementFunction('img')
export const input = elementFunction('input')
export const label = elementFunction('label')
export const li = elementFunction('li')
export const p = elementFunction('p')
export const section = elementFunction('section')
export const strong = elementFunction('strong')
export const ul = elementFunction('ul')
