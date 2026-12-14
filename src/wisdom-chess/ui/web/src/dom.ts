/**
 * Creates an element, assigns it the given properties in order, and
 * appends the children.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<HTMLElementTagNameMap[K]> | null = null,
    ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag)
    if (props) {
        Object.assign(element, props)
    }
    element.append(...children)
    return element
}
