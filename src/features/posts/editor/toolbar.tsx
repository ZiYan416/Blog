"use client"

import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Highlighter,
  List,
  ListOrdered,
  ListTodo,
  Quote,
  Heading1,
  Heading2,
  Heading3,
  Code,
  Image as ImageIcon,
  Terminal,
  Eye,
  Columns,
  Link as LinkIcon,
  Ellipsis,
  Table as TableIcon,
  Minus,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Loader2,
  type LucideIcon,
} from 'lucide-react'
import type { Editor } from '@tiptap/react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

export type ViewMode = 'source' | 'rich' | 'split'
export type MarkdownAction =
  | 'bold' | 'italic' | 'underline' | 'highlight'
  | 'h1' | 'h2' | 'h3'
  | 'list' | 'ordered-list' | 'task-list'
  | 'quote' | 'code' | 'code-block'
  | 'image' | 'link'
  | 'table' | 'hr'
  | 'align-left' | 'align-center' | 'align-right'

interface ToolbarProps {
  viewMode: ViewMode
  onViewModeChange: (mode: ViewMode) => void
  onAction: (action: MarkdownAction) => void
  editor: Editor | null
  uploadingImages?: boolean
}

interface ToolbarItem {
  icon: LucideIcon
  title: string
  shortcut?: string
  action: MarkdownAction
  isActive?: (editor: Editor) => boolean
}

const textFormatItems: ToolbarItem[] = [
  {
    icon: Bold,
    title: '加粗',
    shortcut: 'Ctrl+B',
    action: 'bold',
    isActive: (editor) => editor.isActive('bold'),
  },
  {
    icon: Italic,
    title: '斜体',
    shortcut: 'Ctrl+I',
    action: 'italic',
    isActive: (editor) => editor.isActive('italic'),
  },
  {
    icon: UnderlineIcon,
    title: '下划线',
    shortcut: 'Ctrl+U',
    action: 'underline',
    isActive: (editor) => editor.isActive('underline'),
  },
  {
    icon: Highlighter,
    title: '高亮',
    shortcut: 'Ctrl+Shift+H',
    action: 'highlight',
    isActive: (editor) => editor.isActive('highlight'),
  },
  {
    icon: Code,
    title: '行内代码',
    shortcut: 'Ctrl+E',
    action: 'code',
    isActive: (editor) => editor.isActive('code'),
  },
]

const paragraphItems: ToolbarItem[] = [
  {
    icon: Heading1,
    title: '一级标题',
    shortcut: 'Ctrl+Alt+1',
    action: 'h1',
    isActive: (editor) => editor.isActive('heading', { level: 1 }),
  },
  {
    icon: Heading2,
    title: '二级标题',
    shortcut: 'Ctrl+Alt+2',
    action: 'h2',
    isActive: (editor) => editor.isActive('heading', { level: 2 }),
  },
  {
    icon: Heading3,
    title: '三级标题',
    shortcut: 'Ctrl+Alt+3',
    action: 'h3',
    isActive: (editor) => editor.isActive('heading', { level: 3 }),
  },
  {
    icon: List,
    title: '无序列表',
    shortcut: 'Ctrl+Shift+8',
    action: 'list',
    isActive: (editor) => editor.isActive('bulletList'),
  },
  {
    icon: ListOrdered,
    title: '有序列表',
    shortcut: 'Ctrl+Shift+7',
    action: 'ordered-list',
    isActive: (editor) => editor.isActive('orderedList'),
  },
  {
    icon: ListTodo,
    title: '任务列表',
    action: 'task-list',
    isActive: (editor) => editor.isActive('taskList'),
  },
  {
    icon: Quote,
    title: '引用',
    shortcut: 'Ctrl+Shift+B',
    action: 'quote',
    isActive: (editor) => editor.isActive('blockquote'),
  },
  {
    icon: Terminal,
    title: '代码块',
    shortcut: 'Ctrl+Alt+C',
    action: 'code-block',
    isActive: (editor) => editor.isActive('codeBlock'),
  },
]

const insertItems: ToolbarItem[] = [
  {
    icon: LinkIcon,
    title: '插入链接',
    shortcut: 'Ctrl+K',
    action: 'link',
    isActive: (editor) => editor.isActive('link'),
  },
  {
    icon: ImageIcon,
    title: '插入图片',
    action: 'image',
  },
  {
    icon: TableIcon,
    title: '插入表格',
    action: 'table',
  },
  {
    icon: Minus,
    title: '分割线',
    action: 'hr',
  },
]

const alignItems: ToolbarItem[] = [
  {
    icon: AlignLeft,
    title: '左对齐',
    action: 'align-left',
    isActive: (editor) => editor.isActive({ textAlign: 'left' }),
  },
  {
    icon: AlignCenter,
    title: '居中',
    action: 'align-center',
    isActive: (editor) => editor.isActive({ textAlign: 'center' }),
  },
  {
    icon: AlignRight,
    title: '右对齐',
    action: 'align-right',
    isActive: (editor) => editor.isActive({ textAlign: 'right' }),
  },
]

function ToolbarGroup({ items, editor, onAction, uploadingImages }: Pick<ToolbarProps, "editor" | "onAction" | "uploadingImages"> & { items: ToolbarItem[] }) {
  return items.map(item => {
    const active = editor && !editor.isDestroyed && item.isActive ? item.isActive(editor) : false
    const busy = item.action === 'image' && uploadingImages
    return (
      <button type="button" key={item.action} data-compact={compact.has(item.action)} aria-label={item.title} aria-pressed={active}
        title={item.shortcut ? item.title + " · " + item.shortcut : item.title}
        disabled={busy} onMouseDown={event => event.preventDefault()} onClick={() => onAction(item.action)}>
        {busy ? <Loader2 className="animate-spin" /> : <item.icon />}
      </button>
    )
  })
}

const tools = [...textFormatItems, ...paragraphItems, ...insertItems, ...alignItems]
const main = new Set<MarkdownAction>(["bold", "italic", "h2", "quote", "list", "ordered-list", "code-block", "link", "image", "table"])
const essential = tools.filter(item => main.has(item.action))
const compact = new Set<MarkdownAction>(["bold", "h2", "link", "image"])
const extra = tools.filter(item => !compact.has(item.action))

export function Toolbar({ viewMode, onViewModeChange, onAction, editor, uploadingImages }: ToolbarProps) {
  return (
    <div className="writer-toolrow" role="group" aria-label="编辑工具">
      <div className="writer-modes">
        <button type="button" title={viewMode === "source" ? "切换到所见即所得" : "切换到源码模式"}
          aria-label={viewMode === "source" ? "切换到所见即所得" : "切换到源码模式"}
          onClick={() => onViewModeChange(viewMode === "source" ? "rich" : "source")}>
          {viewMode === "source" ? <Eye /> : <Code />}<span>{viewMode === "source" ? "富文本" : "源码"}</span>
        </button>
        <button type="button" title={viewMode === "split" ? "退出分栏" : "分栏编辑"} aria-pressed={viewMode === "split"}
          onClick={() => onViewModeChange(viewMode === "split" ? "rich" : "split")}><Columns /></button>
      </div>
      <div className="writer-formats">
        <ToolbarGroup items={essential} editor={editor} onAction={onAction} uploadingImages={uploadingImages} />
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-label="更多格式" title="更多格式"><Ellipsis /></button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="studio writer-more" onCloseAutoFocus={event => event.preventDefault()}>
          {extra.map(item => (
            <DropdownMenuItem key={item.action} data-repeated={main.has(item.action)} onSelect={() => onAction(item.action)}>
              <item.icon size={16} />{item.title}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
