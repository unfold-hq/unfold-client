import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const [root = '.'] = process.argv.slice(2)

const SHEET =
  'M54.61 6.826L8.824 26.31A2.5 2.5 0 0 0 8.643 30.825L27.671 40.792A2.1 2.1 0 0 0 30.254 40.281L56.347 9.17A1.5 1.5 0 0 0 54.61 6.826Z'
const FOLD =
  'M55.414 21.903L45.927 55.474A2.5 2.5 0 0 1 41.754 56.562L32.699 47.507A2.1 2.1 0 0 1 32.575 44.672L52.822 20.532A1.5 1.5 0 0 1 55.414 21.903Z'

const LOOKS = {
  ink: { ground: '#141A1D', sheet: '#F4F6F2', fold: '#D85365' },
  paper: { ground: '#F4F6F2', sheet: '#141A1D', fold: '#D23A4E' },
  red: { ground: '#D23A4E', sheet: '#F4F6F2', fold: '#141A1D' }
}

const mark = (sheet, fold) =>
  `<path d="${SHEET}" fill="${sheet}"/><path d="${FOLD}" fill="${fold}"/>`

const svg = (body, viewBox) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="100%" height="100%">${body}</svg>`

const appIcon = ({ ground, sheet, fold }) =>
  svg(
    `<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="10" stdDeviation="12" flood-opacity=".3"/></filter></defs>
     <rect x="100" y="100" width="824" height="824" rx="186" fill="${ground}" filter="url(#s)"/>
     <g transform="translate(240 244) scale(8.4)">${mark(sheet, fold)}</g>`,
    '0 0 1024 1024'
  )

const fullBleedIcon = ({ ground, sheet, fold }) =>
  svg(
    `<rect width="1024" height="1024" fill="${ground}"/><g transform="translate(208 212) scale(9.4)">${mark(sheet, fold)}</g>`,
    '0 0 1024 1024'
  )

const plainMark = (sheet, fold, viewBox = '0 0 64 64') => svg(mark(sheet, fold), viewBox)

const developmentIcon = svg(
  `<rect x="100" y="100" width="824" height="824" rx="186" fill="${LOOKS.ink.ground}"/>
   <g transform="translate(240 200) scale(8.4)">${mark(LOOKS.ink.sheet, LOOKS.ink.fold)}</g>
   <rect x="300" y="742" width="424" height="120" rx="60" fill="${LOOKS.ink.fold}"/>
   <text x="512" y="826" font-family="sans-serif" font-weight="700" font-size="84" text-anchor="middle" fill="${LOOKS.ink.sheet}">DEV</text>`,
  '0 0 1024 1024'
)

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
const page = await browser.newPage()

async function png(markup, width, height = width) {
  await page.setViewportSize({ width, height })
  await page.setContent(`<style>*{margin:0}svg{display:block}</style>${markup}`)
  return page.screenshot({ omitBackground: true })
}

const webpFromPng = (bytes) =>
  page.evaluate(
    async (source) => {
      const image = new Image()
      image.src = source
      await image.decode()
      const canvas = Object.assign(document.createElement('canvas'), {
        width: image.width,
        height: image.height
      })
      canvas.getContext('2d').drawImage(image, 0, 0)
      return canvas.toDataURL('image/webp', 0.95).split(',')[1]
    },
    `data:image/png;base64,${bytes.toString('base64')}`
  )

function icns(entries) {
  const chunks = entries.map(([type, bytes]) => {
    const head = Buffer.alloc(8)
    head.write(type, 0, 'latin1')
    head.writeUInt32BE(bytes.length + 8, 4)
    return Buffer.concat([head, bytes])
  })
  const body = Buffer.concat(chunks)
  const head = Buffer.alloc(8)
  head.write('icns', 0, 'latin1')
  head.writeUInt32BE(body.length + 8, 4)
  return Buffer.concat([head, body])
}

function ico(entries) {
  const head = Buffer.alloc(6 + entries.length * 16)
  head.writeUInt16LE(1, 2)
  head.writeUInt16LE(entries.length, 4)
  let offset = head.length
  entries.forEach(([size, bytes], index) => {
    const at = 6 + index * 16
    head.writeUInt8(size % 256, at)
    head.writeUInt8(size % 256, at + 1)
    head.writeUInt16LE(1, at + 4)
    head.writeUInt16LE(32, at + 6)
    head.writeUInt32LE(bytes.length, at + 8)
    head.writeUInt32LE(offset, at + 12)
    offset += bytes.length
  })
  return Buffer.concat([head, ...entries.map(([, bytes]) => bytes)])
}

const write = (path, bytes) => writeFileSync(join(root, path), bytes)

const ink = appIcon(LOOKS.ink)
const paper = appIcon(LOOKS.paper)
const red = appIcon(LOOKS.red)

write('resources/build/icon.png', await png(ink, 1024))
write('resources/icon.png', await png(ink, 256))
write('resources/icon-dev.png', await png(developmentIcon, 256))
write('resources/icon-dev-mac.png', await png(developmentIcon, 256))
write('resources/app-icons/orca-watercolor.png', await png(paper, 1024))
write('resources/app-icons/orca-watercolor-mac.png', await png(paper, 1024))
write('resources/app-icons/orca-blue.png', await png(red, 1024))

const icnsSizes = [
  ['icp4', 16],
  ['icp5', 32],
  ['ic11', 32],
  ['ic12', 64],
  ['ic07', 128],
  ['ic13', 256],
  ['ic08', 256],
  ['ic14', 512],
  ['ic09', 512],
  ['ic10', 1024]
]
const icnsEntries = []
for (const [type, size] of icnsSizes) {
  icnsEntries.push([type, await png(ink, size)])
}
write('resources/build/icon.icns', icns(icnsEntries))

const icoEntries = []
for (const size of [16, 24, 32, 48, 64, 128, 256]) {
  icoEntries.push([size, await png(ink, size)])
}
write('resources/build/icon.ico', ico(icoEntries))

const menuBar = plainMark('#000', '#000', '-22 4 108 56')
write('resources/tray/orca-menu-barTemplate.png', await png(menuBar, 22, 14))
write('resources/tray/orca-menu-barTemplate@2x.png', await png(menuBar, 44, 28))

for (const [name, look] of [
  ['watercolor', paper],
  ['blue', red]
]) {
  const preview = await webpFromPng(await png(look, 256))
  write(
    `src/renderer/src/assets/app-icons/orca-${name}-preview.webp`,
    Buffer.from(preview, 'base64')
  )
}

write(
  'resources/logo.svg',
  `${plainMark('#fff', '#fff', '6 5 52 53').replace(' width="100%" height="100%"', ' width="52" height="53"')}\n`
)

write('mobile/assets/icon.png', await png(fullBleedIcon(LOOKS.ink), 1024))
write(
  'mobile/assets/adaptive-icon.png',
  await png(plainMark(LOOKS.ink.sheet, LOOKS.ink.fold, '-32 -32 128 128'), 1024)
)
write(
  'mobile/assets/splash-icon.png',
  await png(plainMark(LOOKS.ink.sheet, LOOKS.ink.fold), 400, 400)
)
write('mobile/assets/favicon.png', await png(ink, 48))
write('mobile/assets/notification-icon.png', await png(plainMark('#fff', '#fff'), 56))

await browser.close()
