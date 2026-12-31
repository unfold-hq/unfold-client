import { toast } from 'sonner'
import type { HostAuthorityKey } from '#shared/execution-host/host-authority'
import { parseGitHubIssueOrPRLink } from '#shared/github/repositories/links'
import {
  githubRepoIdentityKey,
  repoUpstreamIdentityKey
} from '#shared/github/repositories/repository-identity-key'
import type { Repo } from '#shared/repository/repo-types'
import { translate as t } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { appStoreActions } from '@/store/actions'
import { resolveRepoSlug } from '@/lib/workspace/catalog/repo-slug-index'
import { openReviews } from '@/components/review-context/review-tabs'
import { lookupGitHubWorkItemByOwnerRepoForSource } from '@/lib/work-items/github/github-work-item-source-lookup'
import { getTaskPageRepoSourceContext } from '@/lib/work-items/task-repo-source-context'
import {
  findGitHubPreviewRouteRepo,
  githubPreviewRepoAuthorityKey,
  githubPreviewRepoIdentity
} from '../../links/previews/native-chat-github-route-repo'

export async function openChatReview(
  url: string,
  authority: HostAuthorityKey | null,
  preferred?: Repo
) {
  const link = parseGitHubIssueOrPRLink(url)
  const profile = useAppStore.getState().activeOrcaProfileId
  const current = () => useAppStore.getState().activeOrcaProfileId === profile
  const failed = () =>
    toast.error(
      t(
        'unfold.reviewFailed',
        'Could not open this pull request. Check the repository and GitHub account, then retry.'
      )
    )
  if (!authority || link?.type !== 'pr') {
    failed()
    return
  }
  const slug = githubRepoIdentityKey(link.slug)
  try {
    const repo =
      preferred ?? (await findGitHubPreviewRouteRepo(useAppStore.getState().repos, authority, link))
    const origin = repo && (await resolveRepoSlug(repo))
    if (!current()) {
      return
    }
    if (
      !repo ||
      githubPreviewRepoAuthorityKey(repo) !== authority ||
      (origin !== slug && repoUpstreamIdentityKey(repo, origin) !== slug)
    ) {
      toast.error(
        t(
          'unfold.reviewMissing',
          'Add the checkout for {{slug}} to review this pull request here.',
          { slug }
        ),
        {
          action: {
            label: t('unfold.reviewAdd', 'Add repository'),
            onClick: () => {
              if (current()) {
                void appStoreActions
                  .addRepo()
                  .then((added) => {
                    if (added && current()) {
                      void openChatReview(url, authority, added)
                    }
                  })
                  .catch(failed)
              }
            }
          }
        }
      )
      return
    }
    const matches = () =>
      current() &&
      useAppStore
        .getState()
        .repos.some((row) => githubPreviewRepoIdentity(row) === githubPreviewRepoIdentity(repo))
    const item = await lookupGitHubWorkItemByOwnerRepoForSource({
      repoPath: repo.path,
      repoId: repo.id,
      sourceContext: getTaskPageRepoSourceContext(repo, 'github'),
      owner: link.slug.owner,
      repo: link.slug.repo,
      host: link.slug.host,
      number: link.number,
      type: 'pr',
      accepts: matches
    })
    if (!current()) {
      return
    }
    const actual = item && parseGitHubIssueOrPRLink(item.url)
    if (
      !item ||
      item.type !== 'pr' ||
      item.repoId !== repo.id ||
      item.number !== link.number ||
      actual?.type !== 'pr' ||
      actual.number !== link.number ||
      githubRepoIdentityKey(actual.slug) !== slug ||
      !matches()
    ) {
      failed()
      return
    }
    openReviews({ repo, item })
  } catch {
    if (current()) {
      failed()
    }
  }
}
