import { desktopCapturer, shell, systemPreferences, type Display, type Point } from 'electron'
import type { PlaneShot } from '#shared/unfold/plane'
import { pieceAround } from './plane-places'

const MOST_ACROSS_PX = 1_920
const JPEG_QUALITY = 88
const SCREEN_RECORDING_PANE =
  'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture'

const mayLook = (): boolean =>
  process.platform !== 'darwin' || systemPreferences.getMediaAccessStatus('screen') === 'granted'

async function screenOf(display: Display): Promise<Electron.NativeImage | null> {
  const { width, height } = display.size
  const sources = await desktopCapturer.getSources({
    types: ['screen'],
    thumbnailSize: {
      width: Math.round(width * display.scaleFactor),
      height: Math.round(height * display.scaleFactor)
    }
  })
  // Linux does not say which screen a source is of; with one screen there is nothing to say.
  const source =
    sources.find(({ display_id: id }) => id === String(display.id)) ??
    (sources.length === 1 ? sources[0] : undefined)
  return source && !source.thumbnail.isEmpty() ? source.thumbnail : null
}

/** What stands on the screen now: around `at`, or all of it. Without a picture the person can still say it. */
export async function takePicture(at: Point | null, display: Display): Promise<PlaneShot> {
  if (!mayLook()) {
    return { picture: null, blocked: true }
  }
  try {
    const screen = await screenOf(display)
    if (!screen) {
      return { picture: null, blocked: false }
    }
    const { bounds } = display
    const scale = screen.getSize().width / bounds.width
    const piece = at ? pieceAround(at, display) : bounds
    const cut = screen.crop({
      x: Math.round((piece.x - bounds.x) * scale),
      y: Math.round((piece.y - bounds.y) * scale),
      width: Math.round(piece.width * scale),
      height: Math.round(piece.height * scale)
    })
    const sharp = cut.getSize()
    const image = sharp.width > MOST_ACROSS_PX ? cut.resize({ width: MOST_ACROSS_PX }) : cut
    return {
      picture: {
        url: `data:image/jpeg;base64,${image.toJPEG(JPEG_QUALITY).toString('base64')}`,
        ...image.getSize(),
        at: at ? { x: (at.x - piece.x) / piece.width, y: (at.y - piece.y) / piece.height } : null
      },
      blocked: false
    }
  } catch (error) {
    console.warn('[plane] no picture of the screen', error)
    return { picture: null, blocked: false }
  }
}

/** macOS lists the app under Screen Recording once it asked for the screen. */
export async function askForPictures(): Promise<void> {
  await desktopCapturer
    .getSources({ types: ['screen'], thumbnailSize: { width: 1, height: 1 } })
    .catch(() => undefined)
  await shell.openExternal(SCREEN_RECORDING_PANE)
}
