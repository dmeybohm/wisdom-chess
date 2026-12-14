// Loads a built site in headless Chrome and plays one move:
//
//   node scripts/smoke-test.mjs <dir>
//
// It serves <dir> on a free local port with the cross-origin isolation
// headers the WASM workers need, waits for the board, moves e2 to e4 with
// the mouse, and waits for the engine's reply. A page error, a console
// error, a failed request or a timeout fails it.
//
// The browser is the one on the machine: CHROME_PATH, else the usual
// locations. puppeteer-core downloads none.

import { createServer } from 'node:http'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import puppeteer from 'puppeteer-core'

const TIMEOUT_MS = 60_000

const CONTENT_TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json',
    '.webmanifest': 'application/manifest+json',
    '.wasm': 'application/wasm',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.txt': 'text/plain; charset=utf-8',
}

const CHROME_CANDIDATES = [
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
]

function fail(message) {
    console.error(`smoke-test: ${message}`)
    process.exit(1)
}

function findChrome() {
    if (process.env.CHROME_PATH) {
        return process.env.CHROME_PATH
    }
    const found = CHROME_CANDIDATES.find(path => existsSync(path))
    if (!found) {
        fail('no Chrome or Chromium found; set CHROME_PATH')
    }
    return found
}

function serve(root) {
    const server = createServer((request, response) => {
        const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname)
        let file = normalize(join(root, path))
        if (file !== root && !file.startsWith(root + sep)) {
            response.writeHead(403).end()
            return
        }
        if (existsSync(file) && statSync(file).isDirectory()) {
            file = join(file, 'index.html')
        }
        if (!existsSync(file)) {
            response.writeHead(404).end()
            return
        }
        response.writeHead(200, {
            'Content-Type': CONTENT_TYPES[extname(file)] ?? 'application/octet-stream',
            'Cross-Origin-Opener-Policy': 'same-origin',
            'Cross-Origin-Embedder-Policy': 'require-corp',
        })
        response.end(readFileSync(file))
    })
    return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)))
}

async function center(page, selector) {
    const element = await page.waitForSelector(selector)
    const box = await element.boundingBox()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

// Each step fails as soon as the page reports a problem.
async function run(page, url, problem) {
    const step = async (what, action) => {
        console.log(`smoke-test: ${what}`)
        await Promise.race([action(), problem])
    }

    await step('loading the page', () => page.goto(url))
    await step('waiting for the board', () =>
        page.waitForFunction(() => document.querySelectorAll('.board .piece').length === 32),
    )
    await step('dragging e2 to e4', async () => {
        const from = await center(page, '.piece.e2')
        const to = await center(page, '.square[data-square="e4"]')
        await page.mouse.move(from.x, from.y)
        await page.mouse.down()
        await page.mouse.move(to.x, to.y, { steps: 10 })
        await page.mouse.up()
        await page.waitForSelector('.piece.e4')
    })
    await step("waiting for the engine's reply", () =>
        page.waitForFunction(() =>
            document.querySelector('.status-bar')?.textContent?.startsWith('White to move'),
        ),
    )
}

async function main() {
    const dir = process.argv[2]
    if (!dir) {
        fail('usage: smoke-test.mjs <dir>')
    }
    const root = resolve(dir)
    if (!existsSync(join(root, 'index.html'))) {
        fail(`${root}/index.html not found`)
    }

    const server = await serve(root)
    const url = `http://127.0.0.1:${server.address().port}/`
    const browser = await puppeteer.launch({
        executablePath: findChrome(),
        headless: true,
        // Chrome's sandbox needs user namespaces, which Ubuntu, CI runners included, restricts.
        args: ['--no-sandbox'],
    })

    let report
    const problem = new Promise((_, reject) => {
        report = message => reject(new Error(message))
    })
    problem.catch(() => {})

    let failed = false
    try {
        const page = await browser.newPage()
        page.setDefaultTimeout(TIMEOUT_MS)
        page.on('pageerror', error => report(`page error: ${error.message}`))
        page.on('console', message => {
            if (message.type() === 'error') {
                report(`console error: ${message.text()}`)
            }
        })
        page.on('requestfailed', request =>
            report(`request failed: ${request.url()} ${request.failure()?.errorText}`),
        )
        page.on('response', response => {
            if (response.status() >= 400) {
                report(`HTTP ${response.status()}: ${response.url()}`)
            }
        })

        await run(page, url, problem)
        console.log('smoke-test: passed')
    } catch (error) {
        failed = true
        console.error(`smoke-test: failed: ${error.message}`)
    } finally {
        await browser.close()
        server.close()
    }
    process.exit(failed ? 1 : 0)
}

await main()
