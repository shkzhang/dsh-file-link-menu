// @vitest-environment jsdom
/**
 * Anchor recognition. Each case builds the DOM the shell actually renders for
 * one surface (see the anchors documented in `surfaces.ts`) plus the cases
 * that must stay with the shell's own menu.
 */
import { describe, expect, it } from 'vitest'
import {
  attachmentTargetOf, detectTarget, httpUrlOf, inToolBody, isPasteName, looksLikePath, menuPointOf, pathCandidateOf, referencePathOf,
  sessionOf,
} from '../src/client/surfaces.ts'

/** Build one element tree from HTML and return the deepest element. */
function deepest(html: string): Element {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  let node: Element = host
  while (node.lastElementChild !== null) node = node.lastElementChild
  return node
}

describe('detectTarget', () => {
  it('claims an external link', () => {
    const node = deepest('<p><a href="https://example.com/a" target="_blank" rel="noopener noreferrer"><span>example</span></a></p>')
    expect(detectTarget(node)).toEqual({ kind: 'link', url: 'https://example.com/a' })
  })

  it('leaves a same-page anchor to the shell', () => {
    const node = deepest('<p><a href="#heading">heading</a></p>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('claims a relative link that names a file, and leaves extensionless paths to the shell', () => {
    // A relative href naming a file is now a file target (agents cite sources
    // as markdown links); an extensionless href (`/docs/guide`) stays with the
    // shell, which owns same-app navigation.
    expect(detectTarget(deepest('<p><a href="/docs/guide.md">guide</a></p>'))).toEqual({
      kind: 'file', path: '/docs/guide.md', source: 'mention',
    })
    expect(detectTarget(deepest('<p><a href="/docs/guide">guide</a></p>'))).toBeUndefined()
  })

  it('claims a delivered file card', () => {
    const node = deepest('<div data-presented-files-row><button title="/tmp/ws/README.md" aria-label="预览 README.md"><span>README.md</span></button></div>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '/tmp/ws/README.md', source: 'presented' })
  })

  it('claims a produced file chip', () => {
    const node = deepest('<div data-produced-files-row><button title="/tmp/ws/src/a.ts"><span>a.ts</span></button></div>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '/tmp/ws/src/a.ts', source: 'produced' })
  })

  it('claims an inline path mention', () => {
    const node = deepest('<p><button class="fileMention" title="/tmp/ws/src/b.ts" aria-label="打开 src/b.ts"><span>src/b.ts</span></button></p>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '/tmp/ws/src/b.ts', source: 'mention' })
  })

  it('leaves a titled button without an accessible label alone', () => {
    const node = deepest('<div><button title="/tmp/ws/src/c.ts"><span>c.ts</span></button></div>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('leaves a non-path title alone', () => {
    const node = deepest('<div><button title="展开更多" aria-label="展开"><span>more</span></button></div>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('claims a tool call argument path', () => {
    const node = deepest('<div data-tool="read_image" data-state="ok"><div role="button"><span><button class="JXwHVq_fileLink">.tmp/iclr-table-references/asid-08.png</button></span></div></div>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '.tmp/iclr-table-references/asid-08.png', source: 'tool' })
  })

  it('leaves an unstamped basename-only tool argument alone', () => {
    // A bare name with no stamp is not something the Host can resolve against
    // the workspace root without risking a different file than the row shows.
    const node = deepest('<div data-tool="read"><div><button class="JXwHVq_fileLink">AGENTS.md</button></div></div>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('claims a tool chip the display layer shortened, through its stamp', () => {
    // The visible text is a name by then; acting on it would resolve the wrong
    // file, so the stamp the display layer left is the only honest source.
    const node = deepest('<div data-tool="read"><div><button class="JXwHVq_fileLink" data-flm-full-path="docs/guide/AGENTS.md" data-flm-shown="AGENTS.md">AGENTS.md</button></div></div>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: 'docs/guide/AGENTS.md', source: 'tool' })
  })

  it('claims a shortened mention through its stamp', () => {
    const node = deepest('<p><code><button class="fileMention" title="/w/src/deep/a.ts" aria-label="open" data-flm-full-path="/w/src/deep/a.ts">a.ts</button></code></p>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '/w/src/deep/a.ts', source: 'mention' })
  })

  it('leaves a tool card control alone', () => {
    const node = deepest('<div data-tool="write"><div role="button" aria-label="展开"><span>展开</span></div></div>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('claims a mention whose path contains a space', () => {
    const node = deepest('<p><code><button class="fileMention" title="/w/plugins/dist/DSH Desktop-2.0.9-universal.dmg" aria-label="打开 …"><svg/></button></code></p>')
    expect(detectTarget(node)).toEqual({
      kind: 'file', path: '/w/plugins/dist/DSH Desktop-2.0.9-universal.dmg', source: 'mention',
    })
  })

  it('claims a chip when the right-click lands on its code wrapper', () => {
    const wrapper = deepest('<p><code><button class="fileMention" title="/w/plugins/dist/DSH Desktop.dmg" aria-label="打开 …">x</button></code></p>')
    const code = wrapper.closest('code') as Element
    expect(detectTarget(code)).toEqual({ kind: 'file', path: '/w/plugins/dist/DSH Desktop.dmg', source: 'mention' })
  })

  it('claims a tool argument whose path contains a space', () => {
    const node = deepest('<div data-tool="write"><div><button class="JXwHVq_fileLink">dist/DSH Desktop-2.0.9-universal.dmg</button></div></div>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: 'dist/DSH Desktop-2.0.9-universal.dmg', source: 'tool' })
  })

  it('claims a bare URL selection', () => {
    expect(detectTarget(null, '  https://example.com/doc  ')).toEqual({ kind: 'link', url: 'https://example.com/doc' })
  })

  it('ignores prose that merely contains a URL', () => {
    expect(detectTarget(null, 'see https://example.com for details')).toBeUndefined()
  })

  it('ignores an empty target', () => {
    expect(detectTarget(null)).toBeUndefined()
  })
})

describe('attachment anchors', () => {
  it('claims a transcript attachment card', () => {
    const node = deepest('<div data-message-attachments><span class="PQRcOa_fileCard" title="20260916-112511232.txt"><span class="PQRcOa_fileName">20260916-112511232.txt</span></span></div>')
    expect(detectTarget(node)).toEqual({ kind: 'attachment', name: '20260916-112511232.txt', source: 'attachment' })
  })

  it('claims a composer attachment card', () => {
    const node = deepest('<div class="Qs40hG_root"><div class="Qs40hG_rail" role="group" aria-label="待发送附件"><div class="Qs40hG_item"><div class="oD8biW_card" title="20260916-112511232.txt"><span class="oD8biW_icon">TXT</span></div></div></div></div>')
    expect(detectTarget(node)).toEqual({ kind: 'attachment', name: '20260916-112511232.txt', source: 'attachment' })
  })

  it('claims a failed composer card, whose element carries a second class', () => {
    const node = deepest('<div class="Qs40hG_root"><div class="Qs40hG_rail" role="group"><div class="Qs40hG_item"><div class="oD8biW_card oD8biW_failed" title="a.txt"><span>a.txt</span></div></div></div></div>')
    expect(detectTarget(node)).toEqual({ kind: 'attachment', name: 'a.txt', source: 'attachment' })
  })

  it('leaves a composer card outside a labelled rail alone', () => {
    const node = deepest('<div class="Qs40hG_root"><div class="Qs40hG_rail"><div class="Qs40hG_item"><div class="oD8biW_card" title="a.txt"><span>a.txt</span></div></div></div></div>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('leaves the composer image thumbnail alone', () => {
    const node = deepest('<div class="Qs40hG_root"><div class="Qs40hG_rail" role="group"><div class="Qs40hG_item"><div class="Qs40hG_thumbnail" title="shot.png"><span>shot.png</span></div></div></div></div>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('leaves an attachment-name title carrying a separator to the path anchors', () => {
    const node = deepest('<div data-message-attachments><span class="PQRcOa_fileCard" title="/tmp/ws/a.txt"><span>a.txt</span></span></div>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('leaves a named card outside every attachment surface alone', () => {
    const node = deepest('<div><div class="somewhere_card" title="a.txt"><span>a.txt</span></div></div>')
    expect(detectTarget(node)).toBeUndefined()
  })
})

describe('reference chip anchors', () => {
  it('claims a rendered @ reference and reads the path out of its token', () => {
    const node = deepest('<p><button type="button" data-ref-chip="file" title="@/tmp/ws/src/a.ts"><span>a.ts</span></button></p>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '/tmp/ws/src/a.ts', source: 'mention' })
  })

  it('claims a quoted reference token and drops its quotes', () => {
    const node = deepest('<p><button type="button" data-ref-chip="file" title="@&quot;/tmp/ws/a b.txt&quot;"><span>a b.txt</span></button></p>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '/tmp/ws/a b.txt', source: 'mention' })
  })

  it('leaves another chip kind to the shell', () => {
    const node = deepest('<p><button type="button" data-ref-chip="session" title="@/tmp/ws/a.ts"><span>a.ts</span></button></p>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('leaves a reference token that is not path-shaped alone', () => {
    const node = deepest('<p><button type="button" data-ref-chip="file" title="@note"><span>note</span></button></p>')
    expect(detectTarget(node)).toBeUndefined()
  })

  it('treats a pasted file reference as an attachment, not as a path', () => {
    const node = deepest('<p><button type="button" data-ref-chip="file" title="@paster-20260916-120514405.txt"><span>paster-20260916-120514405.txt</span></button></p>')
    const target = { kind: 'attachment', name: 'paster-20260916-120514405.txt', source: 'attachment' }
    expect(detectTarget(node)).toEqual(target)
    // The click side claims it too, so a pasted reference previews like a card.
    expect(attachmentTargetOf(node)).toEqual(target)
  })

  it('leaves a workspace reference to the shell on click, and still gives it the menu', () => {
    const node = deepest('<p><button type="button" data-ref-chip="file" title="@src/a.ts"><span>a.ts</span></button></p>')
    expect(attachmentTargetOf(node)).toBeUndefined()
    expect(detectTarget(node)).toEqual({ kind: 'file', path: 'src/a.ts', source: 'mention' })
  })
})

describe('helpers', () => {
  it('accepts only http and https URLs', () => {
    expect(httpUrlOf('https://example.com/x')).toBe('https://example.com/x')
    expect(httpUrlOf('file:///etc/passwd')).toBeUndefined()
    expect(httpUrlOf('javascript:alert(1)')).toBeUndefined()
  })

  it('recognizes path-shaped strings, including names with spaces', () => {
    expect(looksLikePath('/tmp/ws/a.ts')).toBe(true)
    expect(looksLikePath('README.md')).toBe(true)
    // A real macOS bundle name: the space must not disqualify the path.
    expect(looksLikePath('plugins/desktop/dist/DSH Desktop-2.0.9-universal.dmg')).toBe(true)
    expect(looksLikePath('two words.txt')).toBe(true)
    expect(looksLikePath('')).toBe(false)
  })

  it('keeps prose out of the path test', () => {
    expect(looksLikePath('展开更多')).toBe(false)
    expect(looksLikePath('两个 词 而已')).toBe(false)
    expect(looksLikePath('Hello world.')).toBe(false)
  })

  it('reads the path out of a reference token', () => {
    expect(referencePathOf('@src/a.ts')).toBe('src/a.ts')
    expect(referencePathOf('  @/tmp/a b.txt  ')).toBe('/tmp/a b.txt')
    expect(referencePathOf('@"src/a b.ts"')).toBe('src/a b.ts')
    expect(referencePathOf('@')).toBeUndefined()
    expect(referencePathOf('@"unclosed')).toBeUndefined()
    expect(referencePathOf('src/a.ts')).toBeUndefined()
  })

  it('recognizes the paste name convention, and only that', () => {
    expect(isPasteName('paster-20260916-120514405.txt')).toBe(true)
    expect(isPasteName('paster-20260916-120514405-notes.txt')).toBe(true)
    expect(isPasteName('notes.txt')).toBe(false)
    expect(isPasteName('paster-/tmp/a.txt')).toBe(false)
    expect(isPasteName('paster-a b.txt')).toBe(false)
    expect(isPasteName('paster-')).toBe(false)
  })
})

describe('position suffixes and decoration', () => {
  it('splits line and line:column suffixes off a path', () => {
    expect(pathCandidateOf('src/a.ts:123')).toEqual({ path: 'src/a.ts', line: 123 })
    expect(pathCandidateOf('/w/src/a.ts:123:45')).toEqual({ path: '/w/src/a.ts', line: 123 })
    expect(pathCandidateOf('a.ts#L12')).toEqual({ path: 'a.ts', line: 12 })
    expect(pathCandidateOf('a.ts#L12-L30')).toEqual({ path: 'a.ts', line: 12 })
    // A bare relative name needs the suffix gone before the shape test passes.
    expect(pathCandidateOf('README.md:9')).toEqual({ path: 'README.md', line: 9 })
    expect(pathCandidateOf('https://example.com/a.ts:1')).toBeUndefined()
  })

  it('keeps version-ish colons that are not positions', () => {
    expect(pathCandidateOf('/w/dist/a.b.0.1.4591.dmg')).toEqual({ path: '/w/dist/a.b.0.1.4591.dmg' })
  })

  it('strips one wrapping quote or backtick layer', () => {
    expect(pathCandidateOf('`src/a.ts`')).toEqual({ path: 'src/a.ts' })
    expect(pathCandidateOf('"/w/a b.ts"')).toEqual({ path: '/w/a b.ts' })
    expect(pathCandidateOf("'a.ts':12")).toEqual({ path: 'a.ts', line: 12 })
  })

  it('carries the line onto file targets', () => {
    const node = deepest('<p><code><button class="fileMention" title="/w/src/a.ts:42" aria-label="打开 …">x</button></code></p>')
    expect(detectTarget(node)).toEqual({ kind: 'file', path: '/w/src/a.ts', source: 'mention', line: 42 })
    const tool = deepest('<div data-tool="write"><div><button class="JXwHVq_fileLink">src/a.ts:7</button></div></div>')
    expect(detectTarget(tool)).toEqual({ kind: 'file', path: 'src/a.ts', source: 'tool', line: 7 })
  })

  it('claims an origin-only URL selection and one trailed by punctuation', () => {
    expect(detectTarget(null, 'https://example.com')).toEqual({ kind: 'link', url: 'https://example.com/' })
    // The parsed URL keeps the hostname-final dot (a valid FQDN form browsers
    // resolve identically); what matters is that the claim happens at all.
    expect(detectTarget(null, 'https://example.com.')).toEqual({ kind: 'link', url: 'https://example.com./' })
    expect(detectTarget(null, 'see https://example.com/doc, ok')).toBeUndefined()
  })

  it('claims a file: anchor as a file and lets other anchors fall through', () => {
    const file = deepest('<a href="file:///w/src/a.ts">src/a.ts</a>')
    expect(detectTarget(file)).toEqual({ kind: 'file', path: 'file:///w/src/a.ts', source: 'mention' })
    // A same-page anchor wrapping plain text still belongs to the shell.
    const samePage = deepest('<a href="#section">跳转</a>')
    expect(detectTarget(samePage)).toBeUndefined()
  })
})

describe('markdown workspace links', () => {
  const anchor = (href: string) => deepest(`<p><a href="${href}">04_experiments.tex:34</a></p>`)

  it('claims a relative citation link with an L-fragment and carries the line', () => {
    expect(detectTarget(anchor('paper/ICLR2027/sections/04_experiments.tex#L34'))).toEqual({
      kind: 'file', path: 'paper/ICLR2027/sections/04_experiments.tex', source: 'mention', line: 34,
    })
  })

  it('takes the first line of a range fragment', () => {
    expect(detectTarget(anchor('paper/sections/table_sim.tex#L72-L90'))).toEqual({
      kind: 'file', path: 'paper/sections/table_sim.tex', source: 'mention', line: 72,
    })
  })

  it('claims a plain relative link without a line', () => {
    expect(detectTarget(anchor('paper/ICLR2027/sections/appendix.tex'))).toEqual({
      kind: 'file', path: 'paper/ICLR2027/sections/appendix.tex', source: 'mention',
    })
  })

  it('decodes percent-encoded hrefs and drops non-line fragments', () => {
    expect(detectTarget(anchor('notes/my%20notes.md'))).toEqual({
      kind: 'file', path: 'notes/my notes.md', source: 'mention',
    })
    expect(detectTarget(anchor('README.md#section'))).toEqual({
      kind: 'file', path: 'README.md', source: 'mention',
    })
  })

  it('keeps http anchors as links and still reads a line suffix on a relative href', () => {
    expect(detectTarget(anchor('https://example.com/x'))).toEqual({ kind: 'link', url: 'https://example.com/x' })
    expect(detectTarget(anchor('src/a.ts:42'))).toEqual({
      kind: 'file', path: 'src/a.ts', source: 'mention', line: 42,
    })
  })
})

describe('markdown renderer file-link chips', () => {
  const chip = () => deepest(
    '<p><button type="button" class="_fileMention_uddqf_85 _fileLink_uddqf_59" title="paper/ICLR2027/sections/appendix.tex">'
    + '<svg width="12" height="12"></svg>appendix.tex:395</button></p>',
  )

  it('claims the renderer file-link chip and reads the line from its text suffix', () => {
    expect(detectTarget(chip())).toEqual({
      kind: 'file', path: 'paper/ICLR2027/sections/appendix.tex', source: 'mention', line: 395,
    })
  })

  it('claims the chip without a line suffix and still without an aria-label', () => {
    const node = deepest(
      '<p><button type="button" class="_fileMention_uddqf_85 _fileLink_uddqf_59" title="paper/ICLR2027/sections/appendix.tex">appendix.tex</button></p>',
    )
    expect(detectTarget(node)).toEqual({
      kind: 'file', path: 'paper/ICLR2027/sections/appendix.tex', source: 'mention',
    })
  })

  it('leaves the chip alone when its title names no path', () => {
    const node = deepest(
      '<p><button type="button" class="_fileMention_uddqf_85 _fileLink_uddqf_59" title="外部资料">appendix.tex</button></p>',
    )
    expect(detectTarget(node)).toBeUndefined()
  })
})

/** The first element of one tree a selector finds, mounted on the document. */
function element(html: string, selector: string): HTMLElement {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  const found = host.querySelector<HTMLElement>(selector)
  if (found === null) throw new Error(`the fixture holds no ${selector}`)
  return found
}

/** The text node of one tree that carries a given text, as a scan or a gesture sees it. */
function textNode(html: string, text: string): Node {
  const host = document.createElement('div')
  host.innerHTML = html
  document.body.append(host)
  const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if (node.nodeValue === text) return node
  }
  throw new Error(`the fixture holds no text node reading ${JSON.stringify(text)}`)
}

/** One tool call as the shell lays it out, around whatever a case puts inside. */
const call = (inner: string): string => `<div data-slot="tool.call.toolview" data-chat-call-id="c1">${inner}</div>`

describe('a tool call’s body', () => {
  it('is the command line a terminal card echoes, and what it printed', () => {
    const command = 'cd ./scripts && ./scripts/build.sh'
    const printed = 'wrote ./scripts/out/a.log'
    const terminalCard = (body: string, description: string): string => call(
      `<div data-sample="bash" role="button" aria-expanded="false"><span>${description}</span></div>`
      + `<div class="X_card"><div class="X_bodyWrap"><div data-terminal data-body>${body}</div></div></div>`,
    )
    expect(inToolBody(textNode(
      terminalCard(`<div class="X_header"><div><span data-command-text="true">${command}</span></div></div>`, ''),
      command,
    ))).toBe(true)
    expect(inToolBody(textNode(terminalCard(`<div class="X_output"><div class="X_line">${printed}</div></div>`, ''), printed))).toBe(true)
  })

  it('is not the description line a terminal card collapses to', () => {
    const summary = 'Run ./scripts/build.sh'
    expect(inToolBody(textNode(
      call(`<div data-sample="bash" role="button" aria-expanded="false"><span>${summary}</span></div><div class="X_card"></div>`),
      summary,
    ))).toBe(false)
  })

  it('is not the path link a styled file row draws on its description line', () => {
    const path = 'plugins/a/src/b.tsx'
    expect(inToolBody(textNode(call(
      '<div data-tool="edit"><div><div role="button" aria-expanded="false"><span>'
      + `<button type="button" class="dsh-claude-file-link"><span>${path}</span></button>`
      + '</span></div></div></div>',
    ), path))).toBe(false)
  })

  it('is what a styled file row mounts for the diff and the file content', () => {
    const changed = '- old line in a/b.ts'
    expect(inToolBody(textNode(call(
      '<div data-tool="edit"><div data-open="true"><div role="button" aria-expanded="true"></div>'
      + `<div class="dsh-claude-file-body"><div class="X_diff"><span>${changed}</span></div></div></div>`,
    ), changed))).toBe(true)
    const content = '1: first line of the file'
    expect(inToolBody(textNode(call(
      '<div data-tool="read"><div data-open="true"><div role="button" aria-expanded="true"></div>'
      + `<div class="dsh-claude-file-body"><div><span>${content}</span></div></div></div>`,
    ), content))).toBe(true)
  })

  it('is the official body wrapper, whatever the tool', () => {
    const input = 'the call’s input'
    expect(inToolBody(textNode(call(
      '<div data-tool="others"><div role="button" aria-expanded="true"></div>'
      + `<div class="X_bodyWrap"><div><span>${input}</span></div></div></div>`,
    ), input))).toBe(true)
  })

  it('is what sits under a disclosure card’s root outside its row, body wrapper unnamed', () => {
    const input = 'the call’s input'
    expect(inToolBody(textNode(call(
      '<div data-tool="others"><div role="button" aria-expanded="true"></div>'
      + `<div class="X_ioCard"><div><span>${input}</span></div></div></div>`,
    ), input))).toBe(true)
  })

  it('is never a card that has no row to expand', () => {
    const path = 'a/b/c.ts'
    expect(inToolBody(textNode(call(`<div data-tool="read"><button class="X_fileLink">${path}</button></div>`), path))).toBe(false)
  })

  it('is not message prose, whatever container it sits in', () => {
    const path = 'a/b/c.ts'
    expect(inToolBody(textNode(call(`<div data-chat-flow-kind="assistant-step"><p>see <span>${path}</span> here</p></div>`), path))).toBe(false)
    // A class that merely contains the body-wrapper token, outside any tool call.
    expect(inToolBody(textNode(`<div data-chat-flow><div class="a_bodyWrap_like"><p><span>${path}</span></p></div></div>`, path))).toBe(false)
  })

  it('answers false for nothing', () => {
    expect(inToolBody(null)).toBe(false)
    expect(inToolBody(undefined)).toBe(false)
    expect(inToolBody(document.createTextNode('loose'))).toBe(false)
  })
})

describe('the conversation a node sits in', () => {
  it('is read off the conversation root, from an element or a text node', () => {
    const root = deepest('<div data-conversation-session="session-a"><div><p><span>text</span></p></div></div>')
    expect(sessionOf(root)).toBe('session-a')
    expect(sessionOf(root.firstChild)).toBe('session-a')
  })

  it('is undefined outside every conversation', () => {
    expect(sessionOf(deepest('<p><span>text</span></p>'))).toBeUndefined()
    expect(sessionOf(null)).toBeUndefined()
  })

  it('treats an empty id as none', () => {
    expect(sessionOf(deepest('<div data-conversation-session=""><span>text</span></div>'))).toBeUndefined()
  })
})

describe('menuPointOf', () => {
  /** Where a laid-out control sits: 180 wide at (40, 44), so 20 tall. */
  const laidOut = (control: Element): void => {
    control.getBoundingClientRect = () => ({ left: 40, right: 220, top: 44, bottom: 64, width: 180, height: 20, x: 40, y: 44 }) as DOMRect
  }

  it('is the pointer for a gesture that carries one', () => {
    const anchor = element('<p><a href="https://example.com/a">a</a></p>', 'a')
    expect(menuPointOf({ clientX: 311, clientY: 190, target: anchor })).toEqual({ x: 311, y: 190 })
    // One axis at zero is still a position; only the pair (0, 0) is not.
    expect(menuPointOf({ clientX: 0, clientY: 44, target: anchor })).toEqual({ x: 0, y: 44 })
    expect(menuPointOf({ clientX: 9, clientY: 0, target: anchor })).toEqual({ x: 9, y: 0 })
  })

  it('is the bottom left of the control a positionless gesture named', () => {
    const button = element('<p><button type="button" title="/w/a.ts"><span>a.ts</span></button></p>', 'button')
    laidOut(button)
    expect(menuPointOf({ clientX: 0, clientY: 0, target: button })).toEqual({ x: 40, y: 64 })
    // A gesture that landed on the text inside the control names the control.
    expect(menuPointOf({ clientX: 0, clientY: 0, target: button.firstElementChild })).toEqual({ x: 40, y: 64 })
  })

  it('is the origin for a positionless gesture with nothing laid out to anchor to', () => {
    // jsdom lays nothing out, which is also what a hidden control reports.
    const anchor = element('<p><a href="https://example.com/a">a</a></p>', 'a')
    expect(menuPointOf({ clientX: 0, clientY: 0, target: anchor })).toEqual({ x: 0, y: 0 })
    expect(menuPointOf({ clientX: 0, clientY: 0, target: null })).toEqual({ x: 0, y: 0 })
  })
})
