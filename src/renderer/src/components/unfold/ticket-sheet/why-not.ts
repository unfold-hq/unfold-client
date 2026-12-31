import { errorMessage } from '#shared/errors/error-message'
import { extractIpcErrorMessage } from '@/runtime/errors/ipc-error'

/** Why something did not work, in the words of what refused it. */
export const whyNot = (error: unknown): string => extractIpcErrorMessage(error, errorMessage(error))
