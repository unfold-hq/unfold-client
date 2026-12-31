import { ImageOff, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { PlaneShot, PlaneWords } from '#shared/unfold/plane'

/** The picture that goes along, with the place that was pointed at. Others can read the ticket, so it says that it goes. */
export function ShownPlace({
  shot: { picture, blocked },
  along,
  onChange,
  words
}: {
  shot: PlaneShot
  along: boolean
  onChange: (along: boolean) => void
  words: PlaneWords
}): React.JSX.Element | null {
  if (!picture) {
    return blocked ? (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <ImageOff className="size-3.5 shrink-0" />
        <span className="flex-1">{words.blocked}</span>
        <Button size="xs" variant="outline" onClick={() => void window.planeHost.allowPictures()}>
          {words.allow}
        </Button>
      </div>
    ) : null
  }
  if (!along) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <ImageOff className="size-3.5 shrink-0" />
        <span className="flex-1">{words.staysOut}</span>
        <Button size="xs" variant="outline" onClick={() => onChange(true)}>
          {words.putBack}
        </Button>
      </div>
    )
  }
  return (
    <figure className="flex flex-col gap-1">
      <div className="relative overflow-hidden rounded-md border border-border">
        <img
          src={picture.url}
          alt={words.pictureOf}
          width={picture.width}
          height={picture.height}
          className="block h-auto w-full"
        />
        {picture.at ? (
          <span
            data-plane-ring=""
            aria-hidden="true"
            style={{ left: `${picture.at.x * 100}%`, top: `${picture.at.y * 100}%` }}
          />
        ) : null}
      </div>
      <figcaption className="flex items-center text-2xs text-muted-foreground">
        <span className="flex-1">{words.goesAlong}</span>
        <Button size="xs" variant="ghost" onClick={() => onChange(false)}>
          <X />
          {words.leaveOut}
        </Button>
      </figcaption>
    </figure>
  )
}
