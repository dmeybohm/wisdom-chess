import { defineConfig } from 'vitest/config'

export default defineConfig({
    server: {
        fs: {
            // The prototype borrows the React frontend's stylesheets and piece images.
            allow: ['..'],
        },
    },
    test: {
        environment: 'jsdom',
    },
})
