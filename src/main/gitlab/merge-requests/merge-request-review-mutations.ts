import { GitLabReviewSchema, type GitLabReview } from '#shared/gitlab/review'
import type {
  GitLabAssignableUser,
  GitLabDiscussionResolveResult,
  GitLabMRInlineCommentInput,
  GitLabMRReviewersUpdateResult,
  MRComment
} from '../../../shared/gitlab/gitlab-types'
import type { IssueSourcePreference } from '../../../shared/repository/repo-types'
import { acquire, release } from '../requests/glab-request-admission'
import { classifyGlabError } from '../requests/glab-error-classification'
import { glabHostnameArgs, glabProjectExecOptions } from '../projects/gitlab-project-ref-resolution'
import { glabExecFileAsync } from '../../git/command-runner/hosted-cli/glab-exec-file'
import type { LocalGitExecOptions } from '../projects/gitlab-known-host-probe'
import type { ProjectRef } from '../projects/project-ref-parser'
import { encodedProject } from '../projects/project-path-encoding'
import { withProjectRef } from './merge-request-project-resolution'
import {
  codeHostFailure,
  classifiedFailure
} from '../../../shared/source-control/code-host-failure-copy'
import { errorMessage } from '../../../shared/errors/error-message'

export async function addMRComment(
  repoPath: string,
  iid: number,
  body: string,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<{ ok: true; comment: MRComment } | { ok: false; error: string }> {
  return withProjectRef<{ ok: true; comment: MRComment } | { ok: false; error: string }>(
    repoPath,
    preference,
    connectionId,
    projectRef,
    async (projectRef) => {
      await acquire()
      try {
        const { stdout } = await glabExecFileAsync(
          [
            'api',
            ...glabHostnameArgs(projectRef, repoPath, connectionId, localGitOptions),
            '-X',
            'POST',
            `projects/${encodedProject(projectRef.path)}/merge_requests/${iid}/notes`,
            '-f',
            `body=${body}`
          ],
          glabProjectExecOptions(repoPath, projectRef, connectionId, localGitOptions)
        )
        const data = JSON.parse(stdout) as {
          id?: number
          author?: { username?: string; avatar_url?: string; state?: string } | null
          body?: string
          created_at?: string
        }
        return {
          ok: true,
          comment: {
            id: data.id ?? Date.now(),
            author: data.author?.username ?? 'You',
            authorAvatarUrl: data.author?.avatar_url ?? '',
            body: data.body ?? body,
            createdAt: data.created_at ?? new Date().toISOString(),
            url: '',
            isBot: data.author?.state === 'bot'
          }
        }
      } catch (err) {
        return { ok: false, error: errorMessage(err) }
      } finally {
        release()
      }
    },
    codeHostFailure('gitlab.projectUnresolved'),
    localGitOptions
  )
}

export async function addMRInlineComment(
  repoPath: string,
  iid: number,
  input: GitLabMRInlineCommentInput,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<{ ok: true; comment: MRComment } | { ok: false; error: string }> {
  return withProjectRef<{ ok: true; comment: MRComment } | { ok: false; error: string }>(
    repoPath,
    preference,
    connectionId,
    projectRef,
    async (projectRef) => {
      const body = input.body.trim()
      if (!body) {
        return codeHostFailure('gitlab.commentBodyRequired')
      }
      await acquire()
      try {
        // Why: glab sends POST fields as JSON and rejects bracketed names there, so the position goes in the query.
        const position = new URLSearchParams({
          'position[position_type]': 'text',
          'position[base_sha]': input.baseSha,
          'position[start_sha]': input.startSha,
          'position[head_sha]': input.headSha,
          'position[old_path]': input.oldPath ?? input.path,
          'position[new_path]': input.path,
          'position[new_line]': String(input.line),
          ...(input.oldLine !== undefined ? { 'position[old_line]': String(input.oldLine) } : {})
        })
        const { stdout } = await glabExecFileAsync(
          [
            'api',
            ...glabHostnameArgs(projectRef, repoPath, connectionId, localGitOptions),
            '-X',
            'POST',
            `projects/${encodedProject(projectRef.path)}/merge_requests/${iid}/discussions?${position}`,
            '-f',
            `body=${body}`
          ],
          glabProjectExecOptions(repoPath, projectRef, connectionId, localGitOptions)
        )
        const data = JSON.parse(stdout) as {
          id?: string
          notes?: {
            id?: number
            author?: { username?: string; avatar_url?: string; state?: string } | null
            body?: string
            created_at?: string
            position?: { new_path?: string; new_line?: number } | null
          }[]
        }
        const note = data.notes?.[0]
        return {
          ok: true,
          comment: {
            id: note?.id ?? Date.now(),
            author: note?.author?.username ?? 'You',
            authorAvatarUrl: note?.author?.avatar_url ?? '',
            body: note?.body ?? body,
            createdAt: note?.created_at ?? new Date().toISOString(),
            url: '',
            threadId: data.id,
            isResolved: false,
            isBot: note?.author?.state === 'bot',
            path: note?.position?.new_path ?? input.path,
            line: note?.position?.new_line ?? input.line
          }
        }
      } catch (err) {
        const msg = errorMessage(err)
        return classifiedFailure(classifyGlabError(msg))
      } finally {
        release()
      }
    },
    codeHostFailure('gitlab.projectUnresolved'),
    localGitOptions
  )
}

export async function submitMRReview(
  repoPath: string,
  iid: number,
  input: GitLabReview,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<GitLabDiscussionResolveResult> {
  return withProjectRef<GitLabDiscussionResolveResult>(
    repoPath,
    preference,
    connectionId,
    projectRef,
    async (projectRef) => {
      const review = GitLabReviewSchema.parse(input)
      const endpoint = `projects/${encodedProject(projectRef.path)}/merge_requests/${iid}`
      const request =
        review.kind === 'mergeWhenReady'
          ? [`${endpoint}/merge`, '-f', `sha=${review.sha}`, '-F', 'auto_merge=true']
          : review.kind === 'approve'
            ? [`${endpoint}/approve`, '-f', `sha=${review.sha}`]
            : review.kind === 'reply'
              ? [
                  `${endpoint}/discussions/${encodeURIComponent(review.discussionId)}/notes`,
                  '-f',
                  `body=${review.body}`
                ]
              : [
                  'graphql',
                  '-f',
                  'query=mutation($project:ID!,$iid:String!){mergeRequestRequestChanges(input:{projectPath:$project,iid:$iid}){errors mergeRequest{iid}}}',
                  '-f',
                  `project=${projectRef.path}`,
                  '-f',
                  `iid=${String(iid)}`
                ]
      await acquire()
      try {
        const { stdout } = await glabExecFileAsync(
          [
            'api',
            ...glabHostnameArgs(projectRef, repoPath, connectionId, localGitOptions),
            '-X',
            review.kind === 'mergeWhenReady' ? 'PUT' : 'POST',
            ...request
          ],
          glabProjectExecOptions(repoPath, projectRef, connectionId, localGitOptions)
        )
        if (review.kind === 'requestChanges') {
          const response = JSON.parse(stdout)
          const result = response.data?.mergeRequestRequestChanges
          if (
            response.errors?.length ||
            result?.errors?.length ||
            String(result?.mergeRequest?.iid) !== String(iid)
          ) {
            return {
              ok: false,
              error:
                result?.errors?.[0] ??
                response.errors?.[0]?.message ??
                'GitLab did not confirm the review.'
            }
          }
        }
        return { ok: true }
      } catch (err) {
        const msg = errorMessage(err)
        return classifiedFailure(classifyGlabError(msg))
      } finally {
        release()
      }
    },
    codeHostFailure('gitlab.projectUnresolved'),
    localGitOptions
  )
}

export async function resolveMRDiscussion(
  repoPath: string,
  iid: number,
  discussionId: string,
  resolved: boolean,
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<GitLabDiscussionResolveResult> {
  return withProjectRef<GitLabDiscussionResolveResult>(
    repoPath,
    preference,
    connectionId,
    projectRef,
    async (projectRef) => {
      const trimmedDiscussionId = discussionId.trim()
      if (!trimmedDiscussionId) {
        return codeHostFailure('gitlab.discussionIdRequired')
      }
      await acquire()
      try {
        // GitLab resolves the entire discussion, not an individual note.
        await glabExecFileAsync(
          [
            'api',
            ...glabHostnameArgs(projectRef, repoPath, connectionId, localGitOptions),
            '-X',
            'PUT',
            `projects/${encodedProject(projectRef.path)}/merge_requests/${iid}/discussions/${encodeURIComponent(trimmedDiscussionId)}`,
            '-f',
            `resolved=${resolved ? 'true' : 'false'}`
          ],
          glabProjectExecOptions(repoPath, projectRef, connectionId, localGitOptions)
        )
        return { ok: true }
      } catch (err) {
        const msg = errorMessage(err)
        return classifiedFailure(classifyGlabError(msg))
      } finally {
        release()
      }
    },
    codeHostFailure('gitlab.projectUnresolved'),
    localGitOptions
  )
}

function mapGitLabReviewer(raw: {
  id?: number
  username?: string | null
  name?: string | null
  avatar_url?: string | null
  state?: string | null
}): GitLabAssignableUser | null {
  if (!raw.username) {
    return null
  }
  return {
    ...(typeof raw.id === 'number' ? { id: raw.id } : {}),
    username: raw.username,
    name: raw.name ?? null,
    avatarUrl: raw.avatar_url ?? '',
    ...(raw.state !== undefined ? { state: raw.state } : {})
  }
}

export async function updateMRReviewers(
  repoPath: string,
  iid: number,
  reviewerIds: number[],
  preference?: IssueSourcePreference,
  connectionId?: string | null,
  projectRef?: ProjectRef | null,
  localGitOptions: LocalGitExecOptions = {}
): Promise<GitLabMRReviewersUpdateResult> {
  return withProjectRef<GitLabMRReviewersUpdateResult>(
    repoPath,
    preference,
    connectionId,
    projectRef,
    async (projectRef) => {
      await acquire()
      try {
        const { stdout } = await glabExecFileAsync(
          [
            'api',
            ...glabHostnameArgs(projectRef, repoPath, connectionId, localGitOptions),
            '-X',
            'PUT',
            `projects/${encodedProject(projectRef.path)}/merge_requests/${iid}`,
            '-f',
            `reviewer_ids=${reviewerIds.join(',')}`
          ],
          glabProjectExecOptions(repoPath, projectRef, connectionId, localGitOptions)
        )
        const data = JSON.parse(stdout) as { reviewers?: Parameters<typeof mapGitLabReviewer>[0][] }
        return {
          ok: true,
          reviewers: (data.reviewers ?? [])
            .map(mapGitLabReviewer)
            .filter((u): u is GitLabAssignableUser => !!u)
        }
      } catch (err) {
        const msg = errorMessage(err)
        return classifiedFailure(classifyGlabError(msg))
      } finally {
        release()
      }
    },
    codeHostFailure('gitlab.projectUnresolved'),
    localGitOptions
  )
}
