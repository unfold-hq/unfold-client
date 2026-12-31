import { ipcMain } from 'electron'
import type { IpcHandleRegistrar } from '../lazy-ipc-handle-group'
import type {
  FeedbackSubmitArgs,
  FeedbackSubmitResult
} from '../../../shared/feedback/feedback-submit-contract'
import type { FeedbackDiagnosticBundleAttachment, FeedbackSubmissionType } from './feedback-request'

type InternalFeedbackSubmitArgs = FeedbackSubmitArgs & {
  submissionType?: FeedbackSubmissionType
  diagnosticBundle?: FeedbackDiagnosticBundleAttachment
  feedbackWithoutDiagnosticBundle?: string
}

export async function submitFeedback(
  _args: InternalFeedbackSubmitArgs
): Promise<FeedbackSubmitResult> {
  return { ok: false, status: null, error: 'This version of Unfold sends no reports.' }
}

export function registerFeedbackHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  if (ipc === ipcMain) {
    ipcMain.removeHandler('feedback:submit')
  }
  ipc.handle('feedback:submit', (_event, args: FeedbackSubmitArgs) => submitFeedback(args))
}
