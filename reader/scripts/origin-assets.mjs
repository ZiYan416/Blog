import { cp } from 'node:fs/promises'

// Hashed files are immutable. A rolling deploy may still have readers on the previous HTML.
await cp('.cache/runtime/client/_astro', '../public/_astro', { recursive: true })
