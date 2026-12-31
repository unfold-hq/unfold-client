// Chinese phrase fixes from high-visibility UI audit round 5.
export const ZH_PHRASE_FIXES_ROUND5 = [
  { pattern: /Unfold集成开发环境/g, replacement: 'Unfold IDE', whenEnIncludes: 'Unfold IDE' },
  { pattern: /Unfold第一/g, replacement: 'Unfold 优先', whenEnIncludes: 'Unfold first' },
  { pattern: /Unfold移动/g, replacement: 'Unfold Remote', whenEnIncludes: 'Unfold Remote' },
  { pattern: /Unfold标志/g, replacement: 'Unfold 标志', whenEnIncludes: 'Unfold logo' },
  { pattern: /喜欢Unfold/g, replacement: '喜欢 Unfold', whenEnIncludes: 'Enjoying Unfold' },
  { pattern: /认识Unfold/g, replacement: '了解 Unfold', whenEnIncludes: 'Get to know Unfold' },
  { pattern: /支持Unfold/g, replacement: '支持 Unfold', whenEnIncludes: 'Support Unfold' },
  { pattern: /展开Unfold/g, replacement: '展开 Unfold', whenEnIncludes: 'Expand Unfold' },
  { pattern: /来自Unfold/g, replacement: '来自 Unfold', whenEnIncludes: 'from Unfold' },
  {
    pattern: /正在重新启动Unfold/g,
    replacement: '正在重启 Unfold',
    whenEnIncludes: 'Restarting Unfold'
  },
  { pattern: /Unfold([\u4e00-\u9fff])/g, replacement: 'Unfold $1', whenEnIncludes: 'Unfold' },
  { pattern: /Linear([\u4e00-\u9fff])/g, replacement: 'Linear $1', whenEnIncludes: 'Linear' },
  { pattern: /Codex([\u4e00-\u9fff])/g, replacement: 'Codex $1', whenEnIncludes: 'Codex' },
  { pattern: /Claude([\u4e00-\u9fff])/g, replacement: 'Claude $1', whenEnIncludes: 'Claude' },
  { pattern: /Claude代码/g, replacement: 'Claude Code', whenEnIncludes: 'Claude Code' },
  { pattern: /GitHub 和Linear/g, replacement: 'GitHub 和 Linear', whenEnIncludes: 'Linear tasks' },
  { pattern: /托管审阅/g, replacement: '托管评审', whenEnIncludes: 'hosted-review' },
  { pattern: /托管审阅/g, replacement: '托管评审', whenEnIncludes: 'Hosted-review' },
  { pattern: /审阅笔记/g, replacement: '评审笔记', whenEnIncludes: 'review note' },
  { pattern: /审阅任务/g, replacement: '评审任务', whenEnIncludes: 'review task' },
  { pattern: /待审阅/g, replacement: '待评审', whenEnIncludes: 'need review' },
  { pattern: /重新审核/g, replacement: '重新评审', whenEnIncludes: 'Re-review' },
  { pattern: /依赖项审核/g, replacement: '依赖项审计', whenEnIncludes: 'dependency audit' },
  { pattern: /Git AI 作者/g, replacement: 'Git AI Author', whenEnIncludes: 'Git AI Author' },
  { pattern: /基本引用/g, replacement: '基础引用', whenEnIncludes: 'base ref' },
  { pattern: /重新开放PR/g, replacement: '重新打开 PR', whenEnIncludes: 'Reopen PR' },
  { pattern: /重新开放/g, replacement: '重新打开', whenEnIncludes: 'reopen' },
  { pattern: /受限制的钥匙/g, replacement: '受限制的密钥', whenEnIncludes: 'restricted keys' },
  { pattern: /更换钥匙/g, replacement: '更换密钥', whenEnIncludes: 'Replace key' },
  {
    pattern: /根据所看到的内容采取行动/g,
    replacement: '根据所看到的内容执行操作',
    whenEnIncludes: 'act on what they see'
  },
  {
    pattern: /建议下一步行动/g,
    replacement: '建议下一步操作',
    whenEnIncludes: 'suggest next actions'
  },
  {
    pattern: /可操作的问题/g,
    replacement: '需处理的问题',
    whenEnIncludes: 'actionable issues'
  },
  {
    pattern: /显示 Unfold 移动按钮/g,
    replacement: '显示 Unfold Remote 按钮',
    whenEnIncludes: 'Show Unfold Remote Button'
  }
]
