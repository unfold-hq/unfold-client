import { useEffect, useState } from 'react'
import { decodeBase64Bytes } from '@/lib/base64-bytes'
import { askUnfold } from '../connection/unfold-client'

const PICTURES_KEPT = 12

const pictures = new Map<string, Promise<string>>()

async function load(id: string, commit: string, name: string): Promise<string> {
  const pieces: Uint8Array<ArrayBuffer>[] = []
  let type = ''
  let from = 0
  do {
    const piece = await askUnfold('work-picture', { id, commit, name, from })
    pieces.push(decodeBase64Bytes(piece.data))
    type = piece.type
    from = piece.next
  } while (from > 0)
  return URL.createObjectURL(new Blob(pieces, { type }))
}

function pictureOf(id: string, commit: string, name: string): Promise<string> {
  const key = `${id} ${commit} ${name}`
  const picture = pictures.get(key) ?? load(id, commit, name)
  pictures.delete(key)
  pictures.set(key, picture)
  picture.catch(() => pictures.delete(key))
  for (const old of [...pictures.keys()].slice(0, -PICTURES_KEPT)) {
    void pictures.get(old)?.then(
      (address) => URL.revokeObjectURL(address),
      () => undefined
    )
    pictures.delete(old)
  }
  return picture
}

/** A picture of a change, as an address the page can show. Empty while it loads, or when there is none. */
export function useWorkPicture(id: string, commit: string, name: string): string {
  const key = `${id} ${commit} ${name}`
  const [loaded, setLoaded] = useState({ key: '', address: '' })
  useEffect(() => {
    if (!name) {
      return undefined
    }
    let gone = false
    pictureOf(id, commit, name).then(
      (address) => {
        if (!gone) {
          setLoaded({ key, address })
        }
      },
      () => undefined
    )
    return () => {
      gone = true
    }
  }, [id, commit, name, key])
  return loaded.key === key ? loaded.address : ''
}
