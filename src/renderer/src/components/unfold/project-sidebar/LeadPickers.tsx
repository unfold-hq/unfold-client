import { useState } from 'react'
import { Paperclip, Mic } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Input } from '@/components/ui/input'
import { useAppStoreKey } from '@/store/use-app-store-keys'
import { useTranslate } from '@/i18n/use-translate'
import { destination, placeOf } from './lead-session-info'
import { latest, type Job } from './lead-book'
import type { Chat } from './LeadDialogue'

export function ChooseChat({ row, chat }: { row: Job; chat: Chat }) {
  const t = useTranslate()
  const [query, search] = useState('')
  const [open, toggle] = useState(false)
  const options = chat.chats
    .filter((l) => !l.snoozed && !l.archived && !l.thread.saved)
    .map((l) => ({ to: destination(l, t), place: placeOf(l, t) }))
    .filter(
      ({ to, place }) =>
        to.session && [to.label, place].some((s) => s.toLowerCase().includes(query.toLowerCase()))
    )
  function send(to: Parameters<typeof chat.log.assign>[1]) {
    toggle(false)
    void chat.log.assign(row, to, chat.agent)
  }
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <Button disabled={chat.log.locked || !!chat.pending} size="inline" variant="link">
          {t('unfold.leadChats.pick', 'Send to…')}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start">
        <div className="space-y-2 p-2 text-sm">
          <p className="max-h-24 overflow-y-auto scrollbar-sleek wrap-anywhere">{row.text}</p>
          <Input
            value={query}
            onChange={(e) => search(e.target.value)}
            aria-label={t('unfold.leadChats.search', 'Search chats')}
            placeholder={t('unfold.leadChats.search', 'Search chats')}
          />
          <div className="max-h-52 overflow-y-auto scrollbar-sleek">
            {options.map(({ to, place }) => (
              <Button
                variant="ghost"
                key={to.key}
                className="h-auto w-full flex-col items-start text-left whitespace-normal wrap-anywhere"
                onClick={() => send(to)}
              >
                {to.label}
                <span className="text-xs font-normal text-muted-foreground">{place}</span>
              </Button>
            ))}
          </div>
          <Button size="sm" variant="outline" onClick={() => send('new')}>
            {t('unfold.leadChats.create', 'Start a new chat')}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}

export function Attach({
  chat,
  selected,
  setupVoice,
  provider
}: {
  chat: Chat
  setupVoice: () => void
  provider: string
  selected: number
}) {
  const t = useTranslate()
  const voice = useAppStoreKey('settings', (settings) => settings?.voice?.enabled === true)
  const [query, search] = useState('')
  const [open, toggle] = useState(false)
  const items = [
    ...chat.log.book.notes
      .filter((n) => n.versions.length && n.versions.at(-1)!.text.length <= 800)
      .map((n) => ({
        id: `note${n.id}`,
        title: n.title,
        checked: chat.references.some((c) => c.note === n.id),
        choose: (v: boolean) =>
          chat.selectNotes((prev) =>
            v ? [...prev, latest(n)] : prev.filter((c) => c.note !== n.id)
          )
      })),
    ...chat.chats.map((line) => ({
      id: `chat${line.key}`,
      title: destination(line, t).label,
      checked: chat.picked.includes(line.key),
      choose: (v: boolean) =>
        chat.pick((prev) => (v ? [...prev, line.key] : prev.filter((k) => k !== line.key)))
    }))
  ].filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()))
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"

          aria-label={t('unfold.leadChats.attach', 'Attach context')}
        >
          <Paperclip />
          {selected || null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" side="top" className="max-w-[90vw]">
        <div className="space-y-2 p-3 text-sm">
          <Input
            type="search"
            aria-label={t('unfold.leadChats.find', 'Find notes and chats')}
            placeholder={t('unfold.leadChats.find', 'Find notes and chats')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="max-h-52 overflow-y-auto scrollbar-sleek">
            {items.map((item) => (
              <label
                key={item.id}
                className="flex cursor-pointer items-center gap-2 rounded-md p-2 wrap-anywhere hover:bg-accent"
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  disabled={!item.checked && chat.picked.length + chat.references.length >= 40}
                  onChange={(e) => item.choose(e.target.checked)}
                />
                {item.title}
              </label>
            ))}
            {!items.length && (
              <p className="p-2 text-muted-foreground">
                {t('unfold.leadChats.noSources', 'No matching notes or chats.')}
              </p>
            )}
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              toggle(false)
              chat.setTab('context')
            }}
          >
            {t('unfold.leadChats.notes', 'Notes and sources')}
          </Button>
          {!voice && (
            <Button variant="ghost" size="sm" onClick={setupVoice}>
              <Mic />
              {t('unfold.guide.voice', 'Set up dictation')}
            </Button>
          )}
          <p className="text-xs text-muted-foreground">
            {t(
              'unfold.coordination.privacy',
              '{{provider}} receives this question and only the context you select. Model charges may apply.',
              { provider }
            )}
          </p>
        </div>
      </PopoverContent>
    </Popover>
  )
}
