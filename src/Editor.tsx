import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { EditorContent, Extension, useEditor, type Editor as RichEditor } from '@tiptap/react'
import { Plugin, PluginKey } from '@tiptap/pm/state'
import { Decoration, DecorationSet } from '@tiptap/pm/view'
import type { Node as RichNode } from '@tiptap/pm/model'
import StarterKit from '@tiptap/starter-kit'
import { Color, FontSize, TextStyle } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Image from '@tiptap/extension-image'
import Highlight from '@tiptap/extension-highlight'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import {
  AlarmClockPlus, AlignCenter, AlignJustify, AlignLeft, AlignRight, Bold, Check,
  ArrowDown, ArrowUp, Download, FileCode2, Focus, History, Printer, TextCursorInput,
  ChevronDown, Eraser, ExternalLink, FileText, Globe, Highlighter, ImagePlus,
  Italic, Link2, List, ListChecks, ListOrdered, Maximize2, Minimize2, Palette,
  Redo2, Search, Strikethrough, Trash2, Underline, Undo2, Unlink, X, PanelLeft, PanelRight, ArrowLeft, ArrowRight,
} from 'lucide-react'
import { download, imageData } from './images'
import { standaloneDocument, finishPage } from './portable'
import { palette } from './model'
import { clean, remember } from './storage'
import { snapshot, sameContent, type RevisionBody } from './historyModel'
import { RevisionPanel } from './RevisionPanel'
import { InlineMenu } from './InlineMenu'
import { blockMatches, normalize, textMatches } from './studioModel'
import { t, english, dir } from './i18n.ts'
import './editor.css'

type Content = { title: string; html: string; color: string; cover?: string }
type Props = {
  note: Content & { id: string }
  notes: { id: string; title: string; board?: string }[]
  createLink: (id: string, title: string) => void
  timerSlot: (node: HTMLSpanElement | null) => void
  onChange: (patch: Partial<Content>) => void
  restore: (previous: RevisionBody) => Promise<void>
  onClose: () => void
  openNote: (id: string) => void
  addAlarm: (title: string) => void
  side: ReactNode
  initialFind?: string
  count: number
  back?: () => void
}

const ink = ['#22263d', '#606475', '#994e25', '#d63852', '#b82d92', '#8a37be', '#5e51ea', '#1262bb', '#077994', '#098355', '#56701b', '#b37000']
const markers = ['#edeff4', '#dde3ed', '#ffd4af', '#ffb9c1', '#ffc5ed', '#ebcaff', '#dcd3ff', '#badcff', '#b4f2fd', '#b2f3cf', '#dbf7ae', '#ffe995']
const blocks = [t('نص عادي', 'Normal text'), t('عنوان رئيسي', 'Heading 1'), t('عنوان فرعي', 'Heading 2'), t('عنوان صغير', 'Heading 3')]
const alignments = [
  ['right', t('يمين', 'Right'), AlignRight], ['center', t('وسط', 'Center'), AlignCenter],
  ['left', t('يسار', 'Left'), AlignLeft], ['justify', t('ضبط', 'Justify'), AlignJustify],
] as const

function webUrl(value: string) {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
  } catch {
    return false
  }
}

const internalLink = (href: string) => /^#note-[\w-]+$/.test(href)

// Find uses decorations so matches never become part of the note or undo history.
const findKey = new PluginKey<DecorationSet>('nasaq-find')
const findExtension = Extension.create({
  name: 'nasaqFind',
  addProseMirrorPlugins() {
    return [new Plugin<DecorationSet>({
      key: findKey,
      state: {
        init: () => DecorationSet.empty,
        apply: (tr, current) => tr.getMeta(findKey) ?? (tr.docChanged ? DecorationSet.empty : current),
      },
      props: { decorations: state => findKey.getState(state) },
    })]
  },
})

type Match = { from: number; to: number; title: boolean; spans: { from: number; to: number }[] }
function matches(doc: RichNode, title: string, query: string) {
  const result: Match[] = textMatches(title, query).map(hit => ({ ...hit, title: true, spans: [] }))
  const blocks: {text: string; start: number}[] = []
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    blocks.push({ text: node.textBetween(0, node.content.size, '', ' '), start: pos + 1 })
    return false
  })
  for (const hit of blockMatches(blocks,query)) result.push({ ...hit, title: false })
  return result
}

async function standaloneHtml(note: Content) {
  const css = 'body{font:17px/1.85 Tahoma,Arial,sans-serif;color:#252837;max-width:730px;padding:32px 6%;margin:auto;overflow-wrap:anywhere}' +
    'img{display:block;max-width:100%;height:auto;border-radius:10px}a{color:#5745c6}ul[data-type="taskList"]{list-style:none;padding:0}' +
    'li[data-checked]{display:flex;gap:10px}li p{margin:0}li[data-checked="true"]>div>p{text-decoration:line-through;opacity:.65}' +
    'blockquote{margin-inline:0;border-inline-start:4px solid #7466e5;padding-inline-start:1em}pre{white-space:pre-wrap;direction:ltr}' +
    'article{white-space:pre-wrap}@media print{body{padding:0}img,li{break-inside:avoid}}'
  const doc = standaloneDocument(note.title.trim() || t('بدون عنوان', 'Untitled'), css)
  const article = doc.createElement('article')
  article.innerHTML = clean(note.html)
  article.querySelectorAll('input').forEach(box => { box.disabled = true })
  // An export is one note. Leave internal link labels readable without exporting private note IDs.
  article.querySelectorAll('a').forEach(a => {
    if (!webUrl(a.getAttribute('href') ?? '')) a.replaceWith(...a.childNodes)
  })
  if (note.cover) {
    const image = doc.createElement('img')
    image.alt = ''
    image.src = note.cover
    doc.body.append(image)
  }
  const heading = doc.createElement('h1')
  heading.dir = 'auto'
  heading.textContent = doc.title
  doc.body.append(heading, article)
  return finishPage(doc)
}

function plainNote(editor: RichEditor, title: string) {
  const lines = [title.trim() || t('بدون عنوان', 'Untitled'), '']
  editor.state.doc.descendants((node, pos) => {
    if (!node.isTextblock) return true
    const parent = editor.state.doc.resolve(pos).parent
    const prefix = parent.type.name === 'taskItem' ? (parent.attrs.checked ? '☑ ' : '☐ ')
      : parent.type.name === 'listItem' ? '• ' : ''
    lines.push(prefix + node.textBetween(0, node.content.size, '', '\n'))
    return false
  })
  return '\uFEFF' + lines.join('\r\n')
}

// Only embedded images move with the note when backing up or working offline.
const localImage = Image.extend({
  addInputRules() { return [] },
  parseHTML() {
    return [{
      tag: 'img[src]',
      getAttrs: (el) => /^data:image\/(png|gif|webp|jpeg);base64,/i.test(el.getAttribute('src') ?? '') ? null : false,
    }]
  },
})

const extensions = [
  findExtension,
  StarterKit.configure({
    heading: { levels: [1, 2, 3] },
    link: {
      openOnClick: false,
      defaultProtocol: 'https',
      isAllowedUri: href => internalLink(href) || webUrl(href),
      HTMLAttributes: { target: '_blank', rel: 'noopener noreferrer' },
    },
  }),
  TextStyle, FontSize, Color,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  TaskList, TaskItem.configure({
    nested: true, a11y: { checkboxLabel: node => node.textContent || t('مهمة جديدة', 'New task') },
  }),
  localImage.configure({
    allowBase64: true,
    resize: { enabled: true, minWidth: 60, minHeight: 40, alwaysPreserveAspectRatio: true },
  }),
]

type Menu = 'paper' | 'ink' | 'highlight' | 'align' | 'link' | 'type' | 'export'
type ToolProps = {
  title: string
  action: (event: MouseEvent<HTMLButtonElement>) => void
  active?: boolean
  disabled?: boolean
  children: ReactNode
  anchor?: string
}

const shortcut: Record<string, string> = {
  [t('عريض', 'Bold')]: 'Ctrl+B',
  [t('مائل', 'Italic')]: 'Ctrl+I',
  [t('تسطير', 'Underline')]: 'Ctrl+U',
  [t('تراجع', 'Undo')]: 'Ctrl+Z',
  [t('إعادة', 'Redo')]: 'Ctrl+Y',
  [t('إغلاق', 'Close')]: 'Esc'
}

function Tool({ title, action, active, disabled, children, anchor }: ToolProps) {
  return <button type="button" className="ne-tool" title={shortcut[title] ? title + ' (' + shortcut[title] + ')' : title} aria-label={title}
    data-ne-menu={anchor} disabled={disabled} aria-pressed={active}
    onMouseDown={event => event.preventDefault()} onClick={action}>{children}</button>
}

function Colors({ colors, value, change, reset }: {
  colors: readonly string[]
  value?: string
  change: (color: string) => void
  reset: () => void
}) {
  const picker = useRef<HTMLInputElement>(null)
  // Native change fires on confirmation. React onChange also fires while dragging the hue slider.
  useEffect(() => {
    const input = picker.current!
    const apply = () => change(input.value)
    input.addEventListener('change', apply)
    return () => input.removeEventListener('change', apply)
  }, [change])
  return <>
    <div className="ne-swatches" style={{ gridTemplateColumns: colors.length === 8 ? 'repeat(4, 1fr)' : undefined }}>
      {colors.map(color => <button key={color} type="button"
        style={{ backgroundColor: color }} aria-label={t('لون', 'Color') + ' ' + color} title={color}
        aria-pressed={color.toLowerCase() === value?.toLowerCase()}
        onClick={() => change(color)} />)}
    </div>
    <div className="ne-row">
      <label className="ne-custom">
        <Palette /> {t('مخصّص', 'Custom')}
        <input ref={picker} type="color" aria-label={t('لون مخصّص', 'Custom color')} defaultValue={value?.startsWith('#') ? value : colors[0]} />
      </label>
      <button type="button" onClick={reset}><Eraser /> {t('إزالة', 'Remove')}</button>
    </div>
  </>
}

function LinkMenu({ editor, notes, openNote, close }: {
  editor: RichEditor
  notes: Props['notes']
  openNote: Props['openNote']
  close: () => void
}) {
  const current: string = editor.getAttributes('link').href ?? ''
  const [tab, setTab] = useState<'note' | 'url'>(webUrl(current) ? 'url' : 'note')
  const [url, setUrl] = useState(webUrl(current) ? current : '')
  const [search, setSearch] = useState('')
  const [invalid, setInvalid] = useState(false)
  const filtered = notes.filter(note => normalize(note.title).includes(normalize(search)))
  const target = notes.find(note => `#note-${note.id}` === current)

  function apply(href: string, text: string) {
    const chain = editor.chain().focus()
    if (current) chain.extendMarkRange('link')
    if (!editor.state.selection.empty || current) {
      chain.setLink({ href }).run()
    } else {
      chain.insertContent({ type: 'text', text, marks: [{ type: 'link', attrs: { href } }] })
        .command(({ tr, state }) => {
          tr.removeStoredMark(state.schema.marks.link)
          return true
        }).run()
    }
    close()
  }

  return <>
    {current && <div className="ne-row ne-current">
      <button type="button" disabled={!target && !webUrl(current)} onClick={() => {
        if (target) openNote(target.id)
        else if (webUrl(current)) window.open(current, '_blank', 'noopener,noreferrer')
        close()
      }}><ExternalLink /> {target ? t('فتح الملاحظة', 'Open note') : internalLink(current) ? t('ملاحظة مفقودة', 'Missing note') : t('فتح الموقع', 'Open website')}</button>
      <button type="button" onClick={() => {
        editor.chain().focus().extendMarkRange('link').unsetLink().run()
        close()
      }}><Unlink /> {t('فك الربط', 'Unlink')}</button>
    </div>}
    <div className="ne-tabs">
      <button type="button" aria-pressed={tab === 'note'} onClick={() => setTab('note')}><FileText /> {t('ملاحظة', 'Note')}</button>
      <button type="button" aria-pressed={tab === 'url'} onClick={() => setTab('url')}><Globe /> {t('موقع', 'Website')}</button>
    </div>
    {tab === 'note' ? <>
      <label className="ne-search">
        <Search />
        <input autoFocus value={search} onChange={event => setSearch(event.target.value)}
          dir="auto" placeholder={t('ابحث عن ملاحظة', 'Search notes')} aria-label={t('ابحث عن ملاحظة', 'Search notes')} />
      </label>
      <div className="ne-options">
        {filtered.map(item => {
          const text = item.title || t('بدون عنوان', 'Untitled')
          return <button type="button" key={item.id} onClick={() => apply(`#note-${item.id}`, text)}>
            <FileText /><span dir="auto">{text}</span>{item.id === target?.id && <Check />}
          </button>
        })}
        {!filtered.length && <p>{notes.length ? t('لم نجد ملاحظة بهذا الاسم', 'No notes match your search.') : t('أنشئ ملاحظة أخرى للربط بها', 'Create another note to link to it.')}</p>}
      </div>
    </> : <form onSubmit={event => {
      event.preventDefault()
      const value = url.trim()
      const href = /^[a-z][\w+.-]*:/i.test(value) ? value : `https://${value}`
      if (!webUrl(href)) return setInvalid(true)
      apply(href, value)
    }}>
      <input type="text" autoFocus dir="ltr" placeholder="https://example.com" aria-label={t('عنوان الموقع', 'Website address')}
        value={url} onChange={event => { setUrl(event.target.value); setInvalid(false) }} />
      {invalid && <p role="alert">{t('اكتب رابط موقع يبدأ بـ https:// أو http://', 'Enter a valid HTTP or HTTPS address.')}</p>}
      <button type="submit" className="ne-primary"><Link2 /> {t('تطبيق الرابط', 'Apply link')}</button>
    </form>}
  </>
}

export default function Editor({ note, initialFind, notes, onChange: change, restore, onClose, openNote, addAlarm, side, count, back, createLink, timerSlot }: Props) {
  const [revisiting, showRevisions] = useState(false)
  const checkpoint = useRef(0)
  function onChange(patch: Partial<Content>) {
    // A checkpoint at the first real edit, and at most one per 10 minutes
    // afterwards. Reading, selection and formatting menus create no copies.
    const now = Date.now()
    if (now - checkpoint.current >= 600_000 && localStorage.getItem('nasaq-auto-history') !== 'off' && !sameContent(note, { ...note, ...patch })) {
      checkpoint.current = now
      if (note.title || note.cover || (note.html && note.html !== '<p></p>')) {
        void remember(note.id, snapshot(note), 'edit').catch(() => {
          setError(t('تعذّر حفظ نسخة في السجل. راجع مساحة التخزين.', 'Could not save a version. Check your available storage.'))
        })
      }
    }
    change(patch)
  }
  const [context, setContext] = useState(() => {
    const pref=localStorage.getItem('nasaq-context')
    return pref ? pref==='open' : (window.innerWidth>=1120 && count>0)
  })
  const dialog = useRef<HTMLDivElement>(null)
  const title = useRef<HTMLInputElement>(null)
  const pickCover = useRef<HTMLInputElement>(null)
  const pickImage = useRef<HTMLInputElement>(null)
  const findField = useRef<HTMLInputElement>(null)
  const [expanded, setExpanded] = useState(false)
  const [focused, setFocused] = useState(false)
  const [query, setQuery] = useState<string | null>(initialFind || null)
  const [cursor, setCursor] = useState(0)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState<{ name: Menu; x: number; y: number } | null>(null)
  const closeMenu = () => setMenu(null)

  const editor = useEditor({
    // Mount after React commits the lazy editor. A suspended render may already
    // have disposed an eagerly created TipTap instance before effects run.
    immediatelyRender: false,
    // Retain indentation and repeated spaces when stored HTML is reopened.
    parseOptions: { preserveWhitespace: 'full' },
    extensions, content: note.html, shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: { class: 'rich-text', dir, role: 'textbox', 'aria-multiline': 'true', 'aria-label': t('محتوى الملاحظة', 'Note content') },
      handlePaste: (_view, event) => {
        const files = Array.from(event.clipboardData?.files ?? []).filter(file => file.type.startsWith('image/'))
        if (!files.length) return false
        void insertImages(files)
        return true
      },
      handleDrop: (view, event) => {
        const files = Array.from(event.dataTransfer?.files ?? []).filter(file => file.type.startsWith('image/'))
        if (!files.length) return false
        const position = view.posAtCoords({ left: event.clientX, top: event.clientY })
        if (position) editor?.commands.setTextSelection(position.pos)
        void insertImages(files)
        return true
      },
    },
    // A caret-only transaction can make TipTap append a trailing paragraph
    // after a list. Reading or finding text must not modify the stored note.
    onUpdate: ({ editor, transaction }) => {
      if (transaction.docChanged) onChange({ html: editor.getHTML() })
    },
  })

  const doc = editor?.state.doc
  const hits = useMemo(() => doc && query ? matches(doc, note.title, query) : [], [doc, query, note.title])
  const activeIndex = hits.length ? cursor % hits.length : 0
  const activeHit = hits[activeIndex]
  const stats = useMemo(() => {
    let tasks = 0, checked = 0
    doc?.descendants(node => {
      if (node.type.name === 'taskItem') {
        tasks++
        if (node.attrs.checked) checked++
      }
    })
    return { words: editor?.getText().trim().split(/\s+/).filter(Boolean).length ?? 0, tasks, checked }
  }, [doc, editor])

  // Focus the search field before scrolling to the first matched paragraph.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return
    const previous = document.activeElement
    if (initialFind) findField.current?.focus()
    else if (!title.current?.value) title.current?.focus()
    else editor.commands.focus('start')
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus() }
  }, [editor, initialFind])

  useEffect(() => {
    if (!editor || editor.isDestroyed || !doc) return
    const decorations = hits.flatMap((item, i) => item.spans.map(({from,to}) =>
      Decoration.inline(from, to, { class: i === activeIndex ? 'ne-hit ne-hit-current' : 'ne-hit' })
    ))
    if (decorations.length || findKey.getState(editor.state) !== DecorationSet.empty) {
      editor.view.dispatch(editor.state.tr.setMeta(findKey, DecorationSet.create(doc, decorations)).setMeta('addToHistory', false))
    }
    if (!activeHit || document.activeElement !== findField.current) return
    if (activeHit.title) {
      title.current?.setSelectionRange(activeHit.from, activeHit.to)
      title.current?.scrollIntoView({ block: 'nearest' })
    } else {
      editor.view.dom.querySelector('.ne-hit-current')?.scrollIntoView({ block: 'nearest' })
    }
  }, [activeIndex, activeHit, doc, editor, hits])

  useEffect(() => {
    if (!menu) return
    window.addEventListener('resize', closeMenu)
    return () => window.removeEventListener('resize', closeMenu)
  }, [menu])

  async function insertImages(files: File[], cover = false) {
    setError('')
    try {
      for (const file of files) {
        const src = await imageData(file)
        if (!editor || editor.isDestroyed) return
        if (cover) onChange({ cover: src })
        else editor.chain().focus().setImage({ src, alt: file.name }).run()
      }
    } catch {
      setError(t('تعذّر إدراج الصورة. اختر صورة صالحة أصغر من 30 ميجابايت.', 'Could not insert the image. Choose a valid image under 30 MB.'))
    }
  }

  async function saveCopy(format: 'txt' | 'html') {
    if (!editor) return
    closeMenu()
    setError('')
    try {
      const content = format === 'txt' ? plainNote(editor, note.title)
        : await standaloneHtml({ ...note, html: editor.getHTML() })
      const blob = new Blob([content], { type: format === 'txt' ? 'text/plain;charset=utf-8' : 'text/html;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const name = note.title.replace(/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/g, '').trim().slice(0, 100) || t('ملاحظة', 'Note')
      download(url, name + '.' + format)
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setError(t('تعذّر تصدير الملف. حاول مرة أخرى.', 'Could not export the file. Try again.'))
    }
  }
  function printNote() {
    closeMenu()
    requestAnimationFrame(() => window.print())
  }
  function startFind() {
    if (!editor) return
    closeMenu()
    if (query === null) {
      const { from, to } = editor.state.selection
      const selected = editor.state.doc.textBetween(from, to, ' ').trim()
      setQuery(selected.length <= 150 ? selected : '')
      setCursor(0)
    }
    requestAnimationFrame(() => { findField.current?.focus(); findField.current?.select() })
  }
  function stopFind() {
    setQuery(null)
    if (activeHit?.title) title.current?.focus()
    else if (activeHit) editor?.chain().setTextSelection({ from: activeHit.from, to: activeHit.to }).focus().run()
    else editor?.commands.focus()
  }
  function advance(reverse: boolean) {
    if (!hits.length) return
    findField.current?.focus()
    setCursor((activeIndex + hits.length + (reverse ? -1 : 1)) % hits.length)
  }
  function toggleFocus() {
    closeMenu()
    setFocused(value => !value)
    editor?.commands.focus()
  }

  if (!editor) return null
  function toggle(name: Menu, button: HTMLElement) {
    if (menu?.name === name) return closeMenu()
    const outer = dialog.current!.getBoundingClientRect()
    const rect = button.getBoundingClientRect()
    setMenu({ name, x: rect.left + rect.width / 2 - outer.left, y: rect.bottom - outer.top + 6 })
  }

  function keydown(event: KeyboardEvent<HTMLDivElement>) {
    event.stopPropagation()
    if (event.nativeEvent.isComposing) return
    const command = event.ctrlKey || event.metaKey
    if (event.key === 'Escape') {
      event.preventDefault()
      if (menu) { closeMenu(); editor?.commands.focus() }
      else if (query !== null) stopFind()
      else if (focused) toggleFocus()
      else if (context && window.innerWidth < 880) setContext(false)
      else onClose()
    }
    if (event.key === 'F8') { event.preventDefault(); toggleFocus() }
    if (command && event.code === 'KeyF') { event.preventDefault(); startFind() }
    if (command && event.code === 'KeyP') { event.preventDefault(); printNote() }
    if (event.key === 'F3' || (event.key === 'Enter' && event.target === findField.current)) {
      event.preventDefault()
      if (query === null) startFind()
      else advance(event.shiftKey)
    }
    if (command && event.code === 'KeyK') {
      event.preventDefault()
      const button = dialog.current?.querySelector<HTMLElement>(focused ? '[data-ne-focus]' : '[data-ne-menu="link"]')
      if (button) {
        button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        toggle('link', button)
      }
    }
    if (event.key === 'Tab' && !event.defaultPrevented) {
      const focusables = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not([type="file"]), select, [contenteditable="true"]') ?? []).filter(el => el.getClientRects().length > 0)
      if (!focusables?.length) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
  }

  const level = editor.getAttributes('heading').level ?? 0
  const fontSize = editor.getAttributes('textStyle').fontSize
  const color = editor.getAttributes('textStyle').color
  const marker = editor.getAttributes('highlight').color
  const isEmpty = editor.isEmpty && editor.state.doc.childCount === 1
  const align = alignments.find(([key]) => editor.isActive({ textAlign: key })) ?? alignments[english ? 2 : 0]
  const AlignIcon = align[2]
  const menuWidth = menu?.name === 'link' ? 314 : 239
  const popupStyle = menu && {
    '--ne-width': `${menuWidth}px`, '--ne-x': `${menu.x}px`, '--ne-y': `${menu.y}px`,
  } as CSSProperties
  const popup = (name: Menu) => (event: MouseEvent<HTMLButtonElement>) => toggle(name, event.currentTarget)
  function setPaper(value: string) {
    onChange({ color: value })
    closeMenu()
    editor?.commands.focus()
  }

  return <><div className="ne-overlay" dir={dir} onKeyDown={keydown} onMouseDown={event => {
    if (event.target === event.currentTarget) onClose()
    else if (!(event.target as Element).closest('.ne-popup, [data-ne-menu]')) closeMenu()
  }}>
    <div ref={dialog} className={`ne-dialog${expanded || focused ? ' ne-full' : ''}${focused ? ' ne-focused' : ''}${context&&!focused?' ns-with-side':''}`} role="dialog" aria-modal="true" aria-label={t('تعديل الملاحظة', 'Edit note')}>
      <header className="ne-top">
        {focused ? <button type="button" data-ne-focus className="ne-exit-focus" onClick={toggleFocus}><Focus/> {t('إنهاء التركيز', 'Exit focus')} <kbd>Esc</kbd></button> : <>
          {back&&<Tool title={t('رجوع للملاحظة السابقة', 'Back to previous note')} action={back}>{english ? <ArrowLeft/> : <ArrowRight/>}</Tool>}
          <Tool title={t('لون الملاحظة', 'Note color')} action={popup('paper')} active={menu?.name === 'paper'} anchor="paper">
            <i className="ne-paper" style={{ backgroundColor: note.color }} /><span>{t('اللون', 'Color')}</span><ChevronDown />
          </Tool>
          <Tool title={note.cover ? t('تغيير الغلاف', 'Change cover') : t('إضافة غلاف', 'Add cover')} action={() => pickCover.current?.click()}>
            <ImagePlus /><span>{note.cover ? t('تغيير الغلاف', 'Change cover') : t('إضافة غلاف', 'Add cover')}</span>
          </Tool>
          <Tool title={t('إضافة منبّه', 'Add alarm')} action={() => addAlarm(note.title)}><AlarmClockPlus /><span>{t('منبّه', 'Alarm')}</span></Tool>
        </>}
        <div className="ne-grow" />
        <span ref={timerSlot} className="ns-editor-timer"/>
        <Tool title={t('بحث في الملاحظة (Ctrl+F)', 'Find in note (Ctrl+F)')} active={query !== null} action={query === null ? startFind : stopFind}><Search /><span>{t('بحث', 'Find')}</span></Tool>
        <Tool title={t('تصدير الملاحظة', 'Export note')} action={popup('export')} active={menu?.name === 'export'} anchor="export">
          <Download /><span>{t('تصدير', 'Export')}</span><ChevronDown/>
        </Tool>
        {!focused && <>
          <Tool title={t('وضع التركيز (F8)', 'Focus mode (F8)')} action={toggleFocus}><Focus/><span>{t('تركيز', 'Focus')}</span></Tool>
          <Tool title={t('الروابط والمواعيد', 'Links and events')} active={context} action={()=>{
            setContext(!context)
            localStorage.setItem('nasaq-context',context?'closed':'open')
          }}>{english ? <PanelRight/> : <PanelLeft/>}<span>{t('الروابط', 'Links')}{count?' · '+count:''}</span></Tool>
          <i className="ne-divider"/>
          <Tool title={expanded ? t('تصغير', 'Exit full screen') : t('ملء الشاشة', 'Full screen')} action={() => setExpanded(!expanded)}>{expanded ? <Minimize2 className="ne-resize" /> : <Maximize2 className="ne-resize" />}</Tool>
        </>}
        <Tool title={t('إغلاق', 'Close')} action={onClose}><X /></Tool>
      </header>
      {!focused && <div className="ne-bar" role="group" aria-label={t('تنسيق النص', 'Text formatting')}>
        <Tool title={t('تراجع', 'Undo')} action={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()}><Undo2 /></Tool>
        <Tool title={t('إعادة', 'Redo')} action={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()}><Redo2 /></Tool>
        <i />
        <Tool title={t('نمط النص وحجمه', 'Text style and size')} action={popup('type')} active={menu?.name === 'type'} anchor="type">
          {fontSize ? parseInt(fontSize, 10) : blocks[level]} <ChevronDown />
        </Tool>
        <i />
        <Tool title={t('عريض', 'Bold')} action={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')}><Bold /></Tool>
        <Tool title={t('مائل', 'Italic')} action={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')}><Italic /></Tool>
        <Tool title={t('تسطير', 'Underline')} action={() => editor.chain().focus().toggleUnderline().run()} active={editor.isActive('underline')}><Underline /></Tool>
        <Tool title={t('شطب', 'Strikethrough')} action={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')}><Strikethrough /></Tool>
        <Tool title={t('لون النص', 'Text color')} action={popup('ink')} active={menu?.name === 'ink'} anchor="ink">
          <b className="ne-letter" style={{ borderColor: color || '#e34e62' }}>A</b>
        </Tool>
        <Tool title={t('تمييز النص', 'Highlight text')} action={popup('highlight')} active={menu?.name === 'highlight'} anchor="highlight">
          <Highlighter style={{ borderColor: marker || '#ffde68' }} />
        </Tool>
        <i />
        <Tool title={t('محاذاة', 'Alignment')} action={popup('align')} active={menu?.name === 'align'} anchor="align"><AlignIcon /></Tool>
        <Tool title={t('قائمة نقطية', 'Bulleted list')} action={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')}><List /></Tool>
        <Tool title={t('قائمة مرقّمة', 'Numbered list')} action={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')}><ListOrdered /></Tool>
        <Tool title={t('قائمة مهام', 'Task list')} action={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive('taskList')}><ListChecks /></Tool>
        <i />
        <Tool title={t('رابط لملاحظة أو موقع (Ctrl+K)', 'Link to a note or website (Ctrl+K)')} action={popup('link')} active={menu?.name === 'link' || editor.isActive('link')} anchor="link"><Link2 /></Tool>
        <Tool title={t('إدراج صورة', 'Insert image')} action={() => pickImage.current?.click()}><ImagePlus /></Tool>
        <Tool title={t('إزالة التنسيق', 'Clear formatting')} action={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}><Eraser /></Tool>
      </div>}
      {query !== null && <div className="ne-find" role="search" aria-label={t('بحث في الملاحظة', 'Find in note')}>
        <label className="ne-search"><Search/>
          <input ref={findField} autoFocus dir="auto" value={query} aria-label={t('ابحث في هذه الملاحظة', 'Find in this note')} placeholder={t('ابحث في هذه الملاحظة…', 'Find in this note…')}
            onChange={event => { setQuery(event.target.value); setCursor(0) }}/>
          <output aria-live="polite">{query.trim() && (hits.length ? <bdi dir="ltr">{activeIndex + 1} / {hits.length}</bdi> : t('لا نتائج', 'No matches'))}</output>
        </label>
        <Tool title={t('النتيجة السابقة (Shift+Enter)', 'Previous match (Shift+Enter)')} action={() => advance(true)} disabled={!hits.length}><ArrowUp/></Tool>
        <Tool title={t('النتيجة التالية (Enter)', 'Next match (Enter)')} action={() => advance(false)} disabled={!hits.length}><ArrowDown/></Tool>
        <Tool title={t('إغلاق البحث', 'Close search')} action={stopFind}><X/></Tool>
      </div>}
      {menu && <div className="ne-popup" style={popupStyle ?? undefined}>
        {menu.name === 'export' && <div className="ne-options">
          <button type="button" onClick={() => void saveCopy('html')}><FileCode2/><span>{t('صفحة بالصور والتنسيق', 'Page with images')}</span><small>HTML</small></button>
          <button type="button" onClick={() => void saveCopy('txt')}><FileText/><span>{t('نص فقط', 'Plain text')}</span><small>TXT</small></button>
          <button type="button" onClick={printNote}><Printer/><span>{t('طباعة الملاحظة', 'Print note')}</span><kbd dir="ltr">Ctrl P</kbd></button>
        </div>}
        {menu.name === 'paper' && <><strong>{t('لون الملاحظة', 'Note color')}</strong>
          <Colors colors={palette} value={note.color} change={setPaper} reset={() => setPaper(palette[0])} /></>}
        {menu.name === 'ink' && <><strong>{t('لون النص', 'Text color')}</strong>
          <Colors colors={ink} value={color}
            change={value => { editor.chain().focus().setColor(value).run(); closeMenu() }}
            reset={() => { editor.chain().focus().unsetColor().run(); closeMenu() }} /></>}
        {menu.name === 'highlight' && <><strong>{t('لون التمييز', 'Highlight color')}</strong>
          <Colors colors={markers} value={marker}
            change={value => { editor.chain().focus().setHighlight({ color: value }).run(); closeMenu() }}
            reset={() => { editor.chain().focus().unsetHighlight().run(); closeMenu() }} /></>}
        {menu.name === 'align' && <div className="ne-options">
          {alignments.map(([key, label, Icon]) => <button type="button" key={key}
            onClick={() => { editor.chain().focus().setTextAlign(key).run(); closeMenu() }}>
            <Icon /><span>{label}</span>{key === align[0] && <Check />}
          </button>)}
        </div>}
        {menu.name === 'type' && <>
          <div className="ne-options">{blocks.map((label, index) => <button key={label} type="button"
            onClick={() => {
              const chain = editor.chain().focus().unsetFontSize()
              if (index === 0) chain.setParagraph().run()
              else chain.setHeading({ level: index as 1 | 2 | 3 }).run()
              closeMenu()
            }}>
            <span style={{ fontWeight: index ? 650 : 400, fontSize: [14, 20, 17, 15][index] }}>{label}</span>
            {index === level && <Check />}
          </button>)}</div>
          <strong>{t('حجم الخط', 'Font size')}</strong>
          <div className="ne-sizes" dir="ltr">{[12, 14, 16, 18, 20, 24, 28, 32, 40, 48].map(size =>
            <button type="button" key={size} aria-pressed={fontSize === `${size}px`} onClick={() => {
              editor.chain().focus().setFontSize(`${size}px`).run()
              closeMenu()
            }}>{size}</button>)}</div>
        </>}
        {menu.name === 'link' && <LinkMenu notes={notes.filter(item => item.id !== note.id)}
          editor={editor} openNote={openNote} close={closeMenu} />}
      </div>}
      {!menu&&query===null&&!revisiting&&<InlineMenu editor={editor} notes={notes} current={note.id}
        createLink={createLink} insertImage={()=>pickImage.current?.click()}/>}
      <div className="ns-page-row">
      <div className="ne-scroll" style={{ '--paper': note.color } as CSSProperties}>
        {note.cover && <div className="ne-cover">
          <img src={note.cover} alt={t('غلاف الملاحظة', 'Note cover')} />
          {!focused && <Tool title={t('إزالة الغلاف', 'Remove cover')} action={() => onChange({ cover: undefined })}><Trash2 /></Tool>}
        </div>}
        <div className="ne-content">
          <h1 dir="auto" className="ne-print-title">{note.title || t('بدون عنوان', 'Untitled')}</h1>
          <input ref={title} className={activeHit?.title ? 'ne-title ne-title-match' : 'ne-title'} aria-label={t('عنوان الملاحظة', 'Note title')} placeholder={t('عنوان الملاحظة', 'Note title')}
            value={note.title} dir="auto" onChange={event => onChange({ title: event.target.value })}
            onKeyDown={event => {
              if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                event.preventDefault()
                editor.commands.focus('start')
              }
            }} />
          <EditorContent editor={editor} className={isEmpty ? 'ne-empty' : ''} onClick={event => {
            const href = (event.target as Element).closest('a')?.getAttribute('href')
            if (!href) return
            event.preventDefault()
            if (event.ctrlKey || event.metaKey) {
              if (internalLink(href)) openNote(href.slice(6))
              else if (webUrl(href)) window.open(href, '_blank', 'noopener,noreferrer')
            } else {
              const button = dialog.current?.querySelector<HTMLElement>(focused ? '[data-ne-focus]' : '[data-ne-menu="link"]')
              if (button) toggle('link', button)
            }
          }} />
        </div>
      </div>
      {context&&!focused&&side}
      </div>
      {(!focused || error) && <footer className="ne-bottom">
        {error ? <span role="alert">{error}</span> : <div className="ne-stats">
          <span><TextCursorInput/>{t('عدد الكلمات', 'Words')} {stats.words}</span>
          {stats.tasks > 0 && <span><ListChecks/>{t('المهام المكتملة', 'Tasks done')} <bdi dir="ltr">{stats.checked} / {stats.tasks}</bdi></span>}
        </div>}
        <div className="ns-note-actions">
          <Tool title={t('سجلّ الملاحظة', 'Note history')} action={() => {closeMenu();showRevisions(true)}}><History/><span>{t('السجلّ', 'History')}</span></Tool>
          <button type="button" className="ne-primary" onClick={onClose}><Check /> {t('تم', 'Done')}</button>
        </div>
      </footer>}
      {[pickImage, pickCover].map((ref, index) => <input type="file" key={index} ref={ref} hidden
        accept="image/*" multiple={!index} onChange={event => {
          void insertImages(Array.from(event.target.files ?? []), !!index)
          event.target.value = ''
        }} />)}
    </div>
  </div>
  {revisiting&&<RevisionPanel note={note} close={()=>showRevisions(false)} restore={restore}/>}
  </>
}
