export type LeadAgent = 'codex' | 'claude'
export type ChatExtract = { title: string; text: string }
export type GuideChat = ChatExtract & { folder: string; canRename: boolean; state: string }
export type GuideEdit = { index: number; title?: string; folder?: string }
export type LeadPart = { text: string; to: number | 'here' | 'new'; reason?: string }
export type LeadFact = { index: number; statement: string; quote: string }
export type GuideAnswer = {
  kind: 'guide'
  answer: string
  handoff?: { index: number; prompt: string }
  sources: number[]
  edits: GuideEdit[]
  parts: LeadPart[]
  facts: LeadFact[]
}
export type LeadRequest = { agent: LeadAgent; question: string } & (
  | { kind: 'guide'; chats: GuideChat[]; folders: string[]; history: string[] }
  | { kind: 'route'; chats: ChatExtract[]; source: number | null }
  | { kind: 'plan'; chats: ChatExtract[] }
  | { kind: 'consult'; chat: ChatExtract; focus: string }
  | { kind: 'combine'; replies: ChatExtract[] }
)
export type LeadPick = { index: number; reason: string; focus: string }
export type LeadResult =
  | GuideAnswer
  | { kind: 'local' | 'clarify' }
  | { kind: 'forward'; index: number; fragment: string }
  | { kind: 'plan'; picks: LeadPick[] }
  | { kind: 'reply'; answer: string; quote: string }
  | { kind: 'summary'; answer: string }
  | { kind: 'unavailable' }
