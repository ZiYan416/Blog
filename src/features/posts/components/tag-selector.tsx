
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { X, Plus, Tag as TagIcon, RefreshCcw } from 'lucide-react'
import { useState } from 'react'

interface TagSelectorProps {
  value: string[]
  onChange: (tags: string[]) => void
  availableTags: string[]
  loading?: boolean
  onRefresh?: () => void
}

export function TagSelector({ value, onChange, availableTags, loading = false, onRefresh }: TagSelectorProps) {
  const [newTagInput, setNewTagInput] = useState('')
  const [isAdding, setIsAdding] = useState(false)

  const toggleTag = (tag: string) => {
    if (value.includes(tag)) {
      onChange(value.filter(t => t !== tag))
    } else {
      onChange([...value, tag])
    }
  }

  const addNewTag = () => {
    if (!newTagInput.trim()) return
    const tag = newTagInput.trim()
    if (!value.includes(tag)) {
      onChange([...value, tag])
    }
    setNewTagInput('')
    setIsAdding(false)
  }

  const choices = Array.from(new Set([...value, ...availableTags]))
  return (
    <div className="writer-tags">
      <header><h3><TagIcon />文章标签</h3>
        <button type="button" onClick={onRefresh} aria-label="刷新标签列表" disabled={loading}>
          <RefreshCcw className={loading ? "animate-spin" : ""} />
        </button>
      </header>
      <div className="writer-choices">
        {choices.map(tag => <button type="button" key={tag} aria-pressed={value.includes(tag)}
          onClick={() => toggleTag(tag)}>{tag}{value.includes(tag) && <X size={13} />}</button>)}
        {!isAdding && <button type="button" onClick={() => setIsAdding(true)}><Plus size={14} />新建标签</button>}
      </div>
      {isAdding && <div className="writer-new-tag">
        <Input autoFocus aria-label="新标签" maxLength={50} placeholder="输入新标签" value={newTagInput}
          onChange={event => setNewTagInput(event.target.value)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return
            if (event.key === "Enter") { event.preventDefault(); addNewTag() }
            if (event.key === "Escape") setIsAdding(false)
          }} />
        <Button type="button" onClick={addNewTag} disabled={!newTagInput.trim()}>确定</Button>
        <button type="button" aria-label="取消新建标签" onClick={() => setIsAdding(false)}><X size={16} /></button>
      </div>}
      <p>{value.length ? "已选 " + value.length + " 个标签" : "未选标签时，将按正文匹配已有标签。发布前可以核对。"}</p>
    </div>
  )
}
