import './index.css'
import { App } from './app'
import {
    ChessEngineEventType,
    ReceiveWorkerMessageCallback,
    WisdomWindow,
    getWisdomWindow,
} from './lib/wisdom_chess'

let receiveWorkerMessageCallback: ReceiveWorkerMessageCallback | null = null
let pending: Array<[ChessEngineEventType, number, string]> = []

const wisdomWindow: WisdomWindow = getWisdomWindow()
wisdomWindow.startWisdomChess = () => {
    new App(document.getElementById('root')!)
}
wisdomWindow.setReceiveWorkerMessageCallback = (cb: ReceiveWorkerMessageCallback) => {
    receiveWorkerMessageCallback = cb
    if (receiveWorkerMessageCallback && pending.length) {
        for (const args of pending) receiveWorkerMessageCallback(...args)
        pending = []
    }
}
wisdomWindow.receiveWorkerMessage = (type, gameId, message) => {
    if (receiveWorkerMessageCallback) {
        receiveWorkerMessageCallback(type, gameId, message)
    } else {
        pending.push([type, gameId, message])
    }
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker
            .register('/sw.js', { scope: '/' })
            .catch(error => console.warn('Service worker registration failed:', error))
    })
}
