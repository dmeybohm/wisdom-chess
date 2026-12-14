/**
 * Calls `func` at most once every `limit` milliseconds. A call inside the
 * limit replaces any call already waiting, and runs when the limit ends.
 */
export function throttle<T extends (...args: never[]) => void>(func: T, limit: number) {
    let lastTimeout: ReturnType<typeof setTimeout> | null = null
    let lastRan: number | null = null
    const throttled = (...args: Parameters<T>) => {
        const now = Date.now()
        if (lastRan === null) {
            func(...args)
            lastRan = now
            return
        }
        const diff = limit - (now - lastRan)
        if (lastTimeout !== null) clearTimeout(lastTimeout)
        if (diff <= 0) {
            func(...args)
            lastRan = now
            lastTimeout = null
            return
        }
        lastTimeout = setTimeout(() => {
            func(...args)
            lastRan = Date.now()
            lastTimeout = null
        }, diff)
    }
    const cancel = () => {
        if (lastTimeout !== null) clearTimeout(lastTimeout)
        lastTimeout = null
    }
    return Object.assign(throttled, { cancel })
}
