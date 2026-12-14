// @vitest-environment jsdom
/**
 * The inline chip layer: which tokens a message body yields, what a confirmed
 * token becomes, and what is never touched.
 *
 * The stat resolver is always a stub — the Host route behind it is covered by
 * `routes.spec.ts`; here it stands in for the Host's yes/no so the cases stay
 * about the layer's own contract.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { attachInlinePathChips, extractPathCandidates, INLINE_ATTR, INLINE_KIND_ATTR, INLINE_TOKEN_ATTR, type InlineChipLayer } from '../src/client/inline.ts'
import { DEFAULT_PREFERENCES, type ChipPreferences } from '../src/client/preferences.ts'
import { CHIP_SELECTOR, recognizeChip } from '../src/client/chips.ts'
import { FULL_PATH_ATTR } from '../src/client/surfaces.ts'

/** Token offsets the extractor answered, as plain strings for compact expects. */
function tokensOf(text: string): string[] {
  return extractPathCandidates(text).map(candidate => candidate.token)
}

/** Mount one HTML fragment under the scan root the layer reads. */
function mount(html: string): HTMLElement {
  const root = document.createElement('div')
  root.id = 'root'
  root.innerHTML = html
  document.body.append(root)
  return root
}

let layer: InlineChipLayer | undefined

afterEach(() => {
  layer?.dispose()
  layer = undefined
  document.body.innerHTML = ''
})

describe('candidate extraction', () => {
  it('yields absolute paths, with or without an extension', () => {
    expect(tokensOf('见 /Users/a/论文/方案.docx 与 /Users/a/附件 目录'))
      .toEqual(['/Users/a/论文/方案.docx', '/Users/a/附件'])
  })

  it('yields a ~-relative path', () => {
    expect(tokensOf('配置在 ~/.codex/skills/pdf/SKILL.md')).toEqual(['~/.codex/skills/pdf/SKILL.md'])
  })

  it('yields a relative path only when it names an extension', () => {
    expect(tokensOf('改 paper/sections/01_introduction.tex 后重编译')).toEqual(['paper/sections/01_introduction.tex'])
    expect(tokensOf('详见 requirements analysis 后半')).toEqual([])
  })

  it('trims prose dressing, ASCII and CJK alike', () => {
    expect(tokensOf('（见 /Users/a/b/c.md，后面还有）')).toEqual(['/Users/a/b/c.md'])
    expect(tokensOf('产出在 `src/a.ts`。')).toEqual(['src/a.ts'])
  })

  it('keeps a leading dot, which begins a path far more often than it ends a sentence', () => {
    // Stripped as punctuation the dot turned `./x/y` into a rooted token,
    // which the Host resolved against the filesystem's root — naming whatever
    // sits there instead of the file the message meant.
    expect(tokensOf('运行 ./scripts/build.sh 后再提交。')).toEqual(['./scripts/build.sh'])
    expect(tokensOf('见 ../docs/指南.md')).toEqual(['../docs/指南.md'])
    expect(tokensOf('（./部署/方案.docx）')).toEqual(['./部署/方案.docx'])
    // A hidden directory is a directory.
    expect(tokensOf('见 .github/workflows/ci.yml')).toEqual(['.github/workflows/ci.yml'])
  })

  it('still trims the punctuation a sentence closes a path with', () => {
    expect(tokensOf('产出在 src/a/b.ts.')).toEqual(['src/a/b.ts'])
    expect(tokensOf('改 src/a/b.ts；再提交')).toEqual(['src/a/b.ts'])
  })

  it('never yields a URL or a bare slash word', () => {
    expect(tokensOf('打开 https://example.com/x/y 和 file://tmp/a')).toEqual([])
    expect(tokensOf('a / b')).toEqual([])
  })
})

describe('wrapping', () => {
  /** Attach with a resolver answering the map, then flush timers. */
  function attachWith(answers: Record<string, { path: string; isDirectory: boolean } | null>): void {
    layer = attachInlinePathChips({
      stat: async token => answers[token] ?? null,
      open: () => {},
    })
  }

  it('wraps a confirmed file token and keeps the surrounding text', async () => {
    const host = mount('<p>交付在 /Users/a/材料/附件1_方案.docx 请查收。</p>')
    attachWith({ '/Users/a/材料/附件1_方案.docx': { path: '/Users/a/材料/附件1_方案.docx', isDirectory: false } })
    await vi.waitFor(() => { expect(host.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    const chip = host.querySelector(`[${INLINE_ATTR}]`)
    expect(chip).not.toBeNull()
    expect(chip!.getAttribute(FULL_PATH_ATTR)).toBe('/Users/a/材料/附件1_方案.docx')
    expect(chip!.getAttribute(INLINE_KIND_ATTR)).toBe('file')
    expect(chip!.getAttribute('title')).toBe('/Users/a/材料/附件1_方案.docx')
    expect(chip!.textContent).toBe('/Users/a/材料/附件1_方案.docx')
    expect(host.querySelector('p')!.textContent).toBe('交付在 /Users/a/材料/附件1_方案.docx 请查收。')
  })

  it('dresses the chip with the official chip classes a page already holds', async () => {
    const host = mount('<p>见 /w/docs/方案.docx</p><code><button class="JXwHVq_fileLink JXwHVq_fileMention" title="/w/other.md">other.md</button></code>')
    layer = attachInlinePathChips({
      stat: async () => ({ path: '/w/docs/方案.docx', isDirectory: false }),
      open: () => {},
    })
    await vi.waitFor(() => { expect(host.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    expect(host.querySelector(`[${INLINE_ATTR}]`)!.className).toBe('JXwHVq_fileLink JXwHVq_fileMention')
  })

  it('never copies a tool-row class, even when the tool button comes first', async () => {
    // The tool card's path button shares the chip class names but is laid out
    // as a full row; copying its classes broke every wrapped chip onto its
    // own line. `querySelector` answers in document order, so the tool
    // button must lose to the inline mention chip behind it — and to no one
    // when it is the only candidate.
    const withMention = mount(
      '<div data-tool="1"><p><button class="JXwHVq_fileLink_row">row</button></p></div>'
      + '<code><button class="JXwHVq_fileLink JXwHVq_fileMention" title="/w/other.md">other.md</button></code>'
      + '<p>见 /w/a.ts</p>',
    )
    layer = attachInlinePathChips({
      stat: async token => token === '/w/a.ts' ? { path: '/w/a.ts', isDirectory: false } : null,
      open: () => {},
    })
    await vi.waitFor(() => { expect(withMention.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    expect(withMention.querySelector(`[${INLINE_ATTR}]`)!.className).toBe('JXwHVq_fileLink JXwHVq_fileMention')

    // The second scenario must not see the first one's observer or chips.
    layer.dispose()
    withMention.remove()
    const toolOnly = mount('<div data-tool="1"><p><button class="JXwHVq_fileLink_row">row</button></p></div><p>见 /w/b.ts</p>')
    layer = attachInlinePathChips({
      stat: async token => token === '/w/b.ts' ? { path: '/w/b.ts', isDirectory: false } : null,
      open: () => {},
    })
    await vi.waitFor(() => { expect(toolOnly.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    expect(toolOnly.querySelector(`[${INLINE_ATTR}]`)!.className).toBe('')
  })

  it('marks a confirmed directory as one and stamps the resolved absolute path', async () => {
    const host = mount('<p>目录 /Users/a/通用版/materials 里。</p>')
    attachWith({ '/Users/a/通用版/materials': { path: '/Users/a/通用版/materials', isDirectory: true } })
    await vi.waitFor(() => { expect(host.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    const chip = host.querySelector(`[${INLINE_ATTR}]`)
    expect(chip!.getAttribute(INLINE_KIND_ATTR)).toBe('dir')
    expect(chip!.getAttribute(FULL_PATH_ATTR)).toBe('/Users/a/通用版/materials')
  })

  it('leaves a token the Host refused as plain text', async () => {
    const host = mount('<p>路径 /Users/a/gone.md 已删。</p>')
    attachWith({ '/Users/a/gone.md': null })
    await new Promise(resolve => { setTimeout(resolve, 30) })
    expect(host.querySelector(`[${INLINE_ATTR}]`)).toBeNull()
    expect(host.querySelector('p')!.textContent).toContain('/Users/a/gone.md')
  })

  it('asks about a distinct token once across passes', async () => {
    const host = mount('<p>a/x.md 与 a/x.md</p>')
    let asks = 0
    layer = attachInlinePathChips({
      stat: async token => {
        asks += 1
        return token === 'a/x.md' ? { path: '/w/a/x.md', isDirectory: false } : null
      },
      open: () => {},
    })
    await vi.waitFor(() => { expect(host.querySelectorAll(`[${INLINE_ATTR}]`)).toHaveLength(2) })
    layer.scan()
    await new Promise(resolve => { setTimeout(resolve, 30) })
    expect(asks).toBe(1)
    expect(host.querySelectorAll(`[${INLINE_ATTR}]`)).toHaveLength(2)
  })

  it('never touches an excluded container', async () => {
    const host = mount('<div data-tool="1"><p>/w/tool/a.ts</p></div><pre>/w/block/a.ts</pre><p>/w/prose/a.ts</p>')
    attachWith({
      '/w/tool/a.ts': { path: '/w/tool/a.ts', isDirectory: false },
      '/w/block/a.ts': { path: '/w/block/a.ts', isDirectory: false },
      '/w/prose/a.ts': { path: '/w/prose/a.ts', isDirectory: false },
    })
    await vi.waitFor(() => { expect(host.querySelectorAll(`[${INLINE_ATTR}]`)).toHaveLength(1) })
    const chips = host.querySelectorAll(`[${INLINE_ATTR}]`)
    expect(chips).toHaveLength(1)
    expect(chips[0]!.getAttribute('title')).toBe('/w/prose/a.ts')
  })

  it('skips a token React rewrote while the Host was asked', async () => {
    const host = mount('<p>先 /w/old/a.ts</p>')
    const paragraph = host.querySelector('p')!
    let resolveStat: (value: { path: string; isDirectory: boolean } | null) => void = () => {}
    layer = attachInlinePathChips({
      stat: token => new Promise(resolve => { resolveStat = token === '/w/old/a.ts' ? resolve : () => resolve(null) }),
      open: () => {},
    })
    await new Promise(resolve => { setTimeout(resolve, 10) })
    // React rewrites the text while the answer is in flight.
    paragraph.textContent = '改成了别的句子。'
    resolveStat({ path: '/w/old/a.ts', isDirectory: false })
    await new Promise(resolve => { setTimeout(resolve, 30) })
    expect(host.querySelector(`[${INLINE_ATTR}]`)).toBeNull()
  })
})

describe('asking the Host', () => {
  /** Ten distinct tokens, as one paragraph a pass asks about at once. */
  const TOKENS = Array.from({ length: 10 }, (_, index) => `/w/ask/${String(index)}/a.ts`)

  it('asks about at most four tokens at once, and about every token in the end', async () => {
    const host = mount(`<p>${TOKENS.map(token => `见 ${token}`).join('，')}</p>`)
    let inFlight = 0
    let mostInFlight = 0
    const asked: string[] = []
    layer = attachInlinePathChips({
      stat: async token => {
        asked.push(token)
        inFlight += 1
        mostInFlight = Math.max(mostInFlight, inFlight)
        // A round trip long enough for the rest of the burst to queue behind.
        await new Promise(resolve => { setTimeout(resolve, 5) })
        inFlight -= 1
        return { path: token, isDirectory: false }
      },
      open: () => {},
    })
    await vi.waitFor(() => { expect(host.querySelectorAll(`[${INLINE_ATTR}]`)).toHaveLength(TOKENS.length) })
    expect(mostInFlight).toBe(4)
    expect(asked).toHaveLength(TOKENS.length)
  })

  it('asks about none of the tokens still waiting when the layer stops', async () => {
    mount(`<p>${TOKENS.map(token => `见 ${token}`).join('，')}</p>`)
    let asked = 0
    layer = attachInlinePathChips({
      stat: async () => {
        asked += 1
        await new Promise(resolve => { setTimeout(resolve, 5) })
        return null
      },
      open: () => {},
    })
    // Four are in flight; the other six wait for a slot.
    await new Promise(resolve => { setTimeout(resolve, 1) })
    layer.dispose()
    await new Promise(resolve => { setTimeout(resolve, 40) })
    expect(asked).toBe(4)
  })
})

describe('integration with the display layer', () => {
  it('the wrapped chip is a recognized chip the re-dress pass styles', async () => {
    const host = mount('<p>/w/docs/方案.docx</p>')
    layer = attachInlinePathChips({
      stat: async () => ({ path: '/w/docs/方案.docx', isDirectory: false }),
      open: () => {},
    })
    await vi.waitFor(() => { expect(host.querySelector(CHIP_SELECTOR)).not.toBeNull() })
    const chip = host.querySelector(CHIP_SELECTOR)!
    expect(recognizeChip(chip)).toMatchObject({ shape: 'mention', path: '/w/docs/方案.docx' })
  })
})

describe('a tool call’s body', () => {
  /** The rendering the settings ask for, with the tool bodies changed. */
  const withBodies = (toolBodies: boolean): ChipPreferences => ({ ...DEFAULT_PREFERENCES, toolBodies })

  /** A terminal card whose body echoes one command on its prompt line. */
  const terminalCard = (command: string): string => (
    `<div data-slot="tool.call.toolview"><div data-sample="bash" role="button" aria-expanded="false"><span>Run</span></div>`
    + `<div class="X_card"><div class="X_bodyWrap"><div data-terminal data-body>`
    + `<div class="X_prompt"><span data-command-text="true">${command}</span></div></div></div></div>`
  )
  const COMMAND = 'cd ./scripts && ./scripts/build.sh'

  it('stays plain text: a command line is a parameter, not prose', async () => {
    const host = mount(terminalCard(COMMAND))
    const stat = vi.fn(async () => ({ path: '/w/scripts/build.sh', isDirectory: false }))
    layer = attachInlinePathChips({ stat, open: () => {} })
    await new Promise(resolve => { setTimeout(resolve, 30) })
    // The Host is not even asked: there is nothing to confirm for a body.
    expect(stat).not.toHaveBeenCalled()
    expect(host.querySelector(`[${INLINE_ATTR}]`)).toBeNull()
    expect(host.textContent).toContain(COMMAND)
  })

  it('is chipped once the settings include it, and unwrapped when they stop', async () => {
    const host = mount(terminalCard(COMMAND) + '<p>见 ./scripts/build.sh 请查收。</p>')
    layer = attachInlinePathChips({
      stat: async () => ({ path: '/w/scripts/build.sh', isDirectory: false }),
      open: () => {},
    })
    await vi.waitFor(() => { expect(host.querySelectorAll(`[${INLINE_ATTR}]`)).toHaveLength(1) })

    layer.configure(withBodies(true))
    await vi.waitFor(() => { expect(host.querySelectorAll(`[${INLINE_ATTR}]`)).toHaveLength(2) })
    const inBody = host.querySelector('[data-terminal]')!.querySelector(`[${INLINE_ATTR}]`)
    expect(inBody?.getAttribute(INLINE_TOKEN_ATTR)).toBe('./scripts/build.sh')

    layer.configure(withBodies(false))
    expect(host.querySelector('[data-terminal]')!.querySelector(`[${INLINE_ATTR}]`)).toBeNull()
    // The command line reads exactly as the shell rendered it.
    expect(host.querySelector('[data-terminal]')!.textContent).toContain(COMMAND)
    // The prose chip is untouched by a setting about tool bodies.
    expect(host.querySelector('p')!.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull()
  })

  it('carries the token it replaced, so an unwrapped chip restores the sentence', async () => {
    const host = mount(terminalCard('Run ./scripts/build.sh;'))
    layer = attachInlinePathChips({
      stat: async () => ({ path: '/w/scripts/build.sh', isDirectory: false }),
      open: () => {},
    })
    layer.configure(withBodies(true))
    await vi.waitFor(() => { expect(host.querySelector('[data-terminal]')!.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    layer.configure(withBodies(false))
    expect(host.querySelector('[data-terminal]')!.textContent).toBe('Run ./scripts/build.sh;')
  })
})

describe('the Settings page', () => {
  it('keeps its sample chips as the page drew them', async () => {
    // The preview prints paths to show what the settings do; they are this
    // plugin's own rendering, not prose to chip.
    const host = mount('<div data-flm-settings-page=""><span data-flm-settings-chip="dsh">src/client/SideChatView.tsx</span></div>')
    const stat = vi.fn(async () => ({ path: '/w/src/client/SideChatView.tsx', isDirectory: false }))
    layer = attachInlinePathChips({ stat, open: () => {} })
    await new Promise(resolve => { setTimeout(resolve, 30) })
    expect(stat).not.toHaveBeenCalled()
    expect(host.querySelector(`[${INLINE_ATTR}]`)).toBeNull()
  })
})

describe('the Session a chip belongs to', () => {
  const stat = vi.fn(async () => ({ path: '/Users/a/材料/方案.docx', isDirectory: false }))
  const open = vi.fn()

  beforeEach(() => { stat.mockClear(); open.mockClear() })

  it('is read off the conversation the text sits in, and travels with the token and the click', async () => {
    const host = mount('<div data-conversation-session="session-a"><p>见 /Users/a/材料/方案.docx</p></div>')
    layer = attachInlinePathChips({ stat, open })
    await vi.waitFor(() => { expect(host.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    expect(stat).toHaveBeenCalledWith('/Users/a/材料/方案.docx', 'session-a')
    host.querySelector(`[${INLINE_ATTR}]`)!.click()
    expect(open).toHaveBeenCalledWith('/Users/a/材料/方案.docx', false, 'session-a')
  })

  it('names each conversation its own: two mounted, one Session each', async () => {
    const host = mount(
      '<div data-conversation-session="session-a"><p>见 /Users/a/材料/方案.docx</p></div>'
      + '<div data-conversation-session="session-b"><p>见 /Users/a/材料/方案.docx</p></div>',
    )
    layer = attachInlinePathChips({ stat, open })
    await vi.waitFor(() => { expect(host.querySelectorAll(`[${INLINE_ATTR}]`)).toHaveLength(2) })
    // The token is asked about once; the Session still travels with each chip.
    expect(stat).toHaveBeenCalledTimes(1)
    const [first, second] = host.querySelectorAll(`[${INLINE_ATTR}]`)
    first!.click()
    second!.click()
    expect(open.mock.calls).toEqual([
      ['/Users/a/材料/方案.docx', false, 'session-a'],
      ['/Users/a/材料/方案.docx', false, 'session-b'],
    ])
  })

  it('falls back to the Session the composition names for text outside every conversation', async () => {
    const host = mount('<p>见 /Users/a/材料/方案.docx</p>')
    layer = attachInlinePathChips({
      stat,
      open,
      session: node => node.parentElement?.closest('[data-conversation-session]')?.getAttribute('data-conversation-session') ?? 'session-injected',
    })
    await vi.waitFor(() => { expect(host.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    expect(stat).toHaveBeenCalledWith('/Users/a/材料/方案.docx', 'session-injected')
    host.querySelector(`[${INLINE_ATTR}]`)!.click()
    expect(open).toHaveBeenCalledWith('/Users/a/材料/方案.docx', false, 'session-injected')
  })

  it('hands the Host no Session for text that belongs to none', async () => {
    const host = mount('<p>见 /Users/a/材料/方案.docx</p>')
    layer = attachInlinePathChips({ stat, open })
    await vi.waitFor(() => { expect(host.querySelector(`[${INLINE_ATTR}]`)).not.toBeNull() })
    // The layer itself names none; what to do about that is the Host caller's.
    expect(stat).toHaveBeenCalledWith('/Users/a/材料/方案.docx', undefined)
  })
})
