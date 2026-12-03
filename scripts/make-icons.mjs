// Genera los PNG de la PWA a partir de public/favicon.svg.
// Uso: npm run icons   (requiere Playwright: npm i -D playwright && npx playwright install chromium)
import { chromium } from 'playwright'
import { readFile, mkdir } from 'node:fs/promises'

const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8')
// Para "maskable" el dibujo debe caber en el 80% central y el fondo llegar a los bordes
const maskable = svg
  .replace('rx="112"', 'rx="0"')
  .replace('translate(256 276)', 'translate(256 270) scale(0.78)')
// Para iPhone el fondo va a sangre (iOS redondea las esquinas)
const apple = svg.replace('rx="112"', 'rx="0"')

const targets = [
  ['icon-192.png', 192, svg],
  ['icon-512.png', 512, svg],
  ['icon-maskable-512.png', 512, maskable],
  ['apple-touch-icon.png', 180, apple],
]

await mkdir(new URL('../public/icons/', import.meta.url), { recursive: true })
const browser = await chromium.launch()
for (const [name, size, source] of targets) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${source}`)
  await page.screenshot({ path: new URL(`../public/icons/${name}`, import.meta.url).pathname, omitBackground: true })
  await page.close()
}
await browser.close()
console.log('Iconos generados en public/icons/')
