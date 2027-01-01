import { NativeChatNeedsYouIsland } from './bot-items/NativeChatNeedsYouIsland'
import { NativeChatNewRowsAnnouncement } from './viewport/new-rows/NativeChatNewRowsMarker'
import { StripesOrRail } from '@/components/unfold/stripes/StripesRail'
import { NativeChatLatestLoadingLine } from './viewport/history/NativeChatLatestLoadingLine'
import { NativeChatMessageRail } from './viewport/rail/NativeChatMessageRail'
type Island = React.ComponentProps<typeof NativeChatNeedsYouIsland>
type Rail = React.ComponentProps<typeof NativeChatMessageRail>
type StripesProps = React.ComponentProps<typeof StripesOrRail>
type Decorations = Island &
  Pick<StripesProps, 'stripes' | 'turnRows' | 'foldTo'> & {
    rail: Rail['rail']
    navigation: { selectRailItem: Rail['onSelect']; pendingRailId: Rail['pendingId'] }
    identity: React.Key | null | undefined
    transcriptKey: string
    isVisible: boolean
    waiting: boolean
    latestWait: boolean
    marked: boolean
  }
export function transcriptDecorations({
  isVisible,
  slots,
  range,
  scrollRef,
  stripes,
  rail,
  turnRows,
  foldTo,
  navigation,
  identity,
  transcriptKey,
  waiting,
  latestWait,
  marked
}: Decorations) {
  return {
    besideJump: isVisible && (
      <NativeChatNeedsYouIsland slots={slots} range={range} scrollRef={scrollRef} />
    ),
    overlays: (
      <>
        <StripesOrRail
          stripes={stripes}
          rail={rail}
          turnRows={turnRows}
          foldTo={foldTo}
          jumpTo={navigation.selectRailItem}
        >
          <NativeChatMessageRail
            key={identity}
            rail={rail}
            onSelect={navigation.selectRailItem}
            pendingId={navigation.pendingRailId}
            listEnabled={isVisible}
          />
        </StripesOrRail>
        <NativeChatLatestLoadingLine
          key={transcriptKey}
          mounted={isVisible && waiting && slots.length > 0}
          shown={latestWait}
        />
        <NativeChatNewRowsAnnouncement marked={marked} />
      </>
    )
  }
}
