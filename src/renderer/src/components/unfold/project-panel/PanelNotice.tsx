import type { ReactNode } from 'react'

/** What a panel says when there is nothing to list, with the one thing to do about it. */
export function PanelNotice({
  title,
  children,
  action
}: {
  title: string
  children?: ReactNode
  action?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col items-start gap-2 px-4 py-5 text-xs text-muted-foreground">
      <p className="text-[13px] font-medium text-foreground">{title}</p>
      {children ? <div className="leading-relaxed">{children}</div> : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  )
}

/** A read that failed while older rows still stand. */
export function PanelProblem({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <p
      role="status"
      className="mx-2 mb-1 rounded-md border border-status-warning-border bg-status-warning-background px-2.5 py-1.5 text-xs wrap-anywhere whitespace-pre-line text-foreground"
    >
      {children}
    </p>
  )
}
