import type { PlanePicture } from '#shared/unfold/plane'

const JPEG_QUALITY = 0.86

/** The picture as a JPEG in base64, with a ring around the place, for whoever only sees the picture. */
export async function withRing({ url, width, height, at }: PlanePicture): Promise<string> {
  const image = new Image()
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const draw = canvas.getContext('2d')
  draw?.drawImage(image, 0, 0, width, height)
  if (at && draw) {
    for (const [colour, line] of [
      ['#ffffff', 0.009],
      ['#111111', 0.004]
    ] as const) {
      draw.beginPath()
      draw.arc(at.x * width, at.y * height, width * 0.036, 0, Math.PI * 2)
      draw.strokeStyle = colour
      draw.lineWidth = width * line
      draw.stroke()
    }
  }
  return canvas.toDataURL('image/jpeg', JPEG_QUALITY).replace(/^[^,]*,/, '')
}
