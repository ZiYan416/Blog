import Link from "next/link"
import { ArrowRight, ArrowUpRight, Eye, ImagePlus, MessageCircle, PenLine, Plus, StickyNote } from "lucide-react"
import type { SectionRow } from "@/features/sections/model"
import type { PendingMessage, StudioPost } from "./posts"

const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" })

export function PostLine({ post, reader, showStats }: { post: StudioPost; reader?: string | null; showStats?: boolean }) {
  return (
    <div className="studio-line">
      <Link href={post.id ? "/admin/posts/" + post.id + "/edit" : "/admin/posts/new"} prefetch={false}>
        <span className="studio-kind" data-public={post.published && !post.revision}>
          {post.published ? post.revision ? "修订中" : post.archived ? "已归档" : "已发布" : "草稿"}
        </span>
        <strong>{post.title}</strong>
        <time dateTime={post.updated_at}>{date.format(new Date(post.updated_at)).replaceAll("-", ".")}</time>
      </Link>
      {showStats && post.published && post.views !== undefined && (
        <Link className="studio-counts" href={"/dashboard/stats?post=" + post.public_id} prefetch={false}
          title="查看文章统计" aria-label={post.title + "，" + post.views + " 次阅读，" + post.comments + " 条评论，查看统计"}>
          <Eye size={15} />{post.views.toLocaleString("zh-CN")}
          <MessageCircle size={14} />{post.comments?.toLocaleString("zh-CN")}
        </Link>
      )}
      {post.published && reader && <a className="studio-public" href={new URL("/post/" + post.public_id, reader).href}
        target="_blank" rel="noopener noreferrer" aria-label={"阅读公开版 " + post.title} title="阅读公开版">
        <ArrowUpRight size={16} />
      </a>}
    </div>
  )
}

export function StudioHome({ posts, pending, count, sections, reviewCount }: {
  posts: StudioPost[]
  pending: PendingMessage[]
  count: number
  sections: SectionRow[]
  reviewCount?: number
}) {
  const drafts = posts.filter(p => p.revision || !p.published)
  const recent = [
    ...posts.filter(p => p.published && !p.revision).map(post => ({ post, updated_at: post.updated_at })),
    ...sections.map(section => ({ section, updated_at: section.updated_at })),
  ].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).slice(0, 6)
  return (
    <div className="studio-page studio-home">
      <header className="studio-heading">
        <h1>工作台</h1>
        <Link className="studio-mobile-inbox" href="/dashboard/comments">待审核 {count}<ArrowRight /></Link>
        <div className="studio-quick">
          <Link href="/admin/posts/new" prefetch={false}><PenLine /> 写文章</Link>
          <Link href="/admin/sections?kind=notes&id=new" prefetch={false}><StickyNote /> 发碎片</Link>
          <Link href="/admin/sections?kind=gallery&id=new" prefetch={false}><ImagePlus /> 上传照片</Link>
        </div>
      </header>
      <div className="studio-columns">
        <div className="studio-writing">
          <section>
            <header><h2>继续写作</h2><Link href="/dashboard/posts?view=drafts">全部草稿 <ArrowRight /></Link></header>
            {drafts.length ? drafts.slice(0, 4).map(p => <PostLine key={p.id ?? "new"} post={p} />) :
              <Link className="studio-empty" href="/admin/posts/new" prefetch={false}>
                <Plus size={19} /> 还没有草稿，写一篇新文章
              </Link>}
          </section>
          <section>
            <header><h2>最近修改</h2><Link href="/dashboard/posts">全部文章 <ArrowRight /></Link></header>
            {recent.map(item => {
              if ("post" in item) return <PostLine key={item.post.id} post={item.post} />
              const { draft, id, updated_at } = item.section
              return <div className="studio-line" key={id}>
                <Link href={"/admin/sections?kind=" + draft.kind + "&id=" + id} prefetch={false}>
                  <span className="studio-kind">{{ notes: "碎片", gallery: "相册", friends: "友人" }[draft.kind]}</span>
                  <strong>{draft.kind === "notes" ? draft.text : draft.title}</strong>
                  <time dateTime={updated_at}>{date.format(new Date(updated_at)).replaceAll("-", ".")}</time>
                </Link>
              </div>
            })}
            {!recent.length && <p className="studio-empty">发布文章或编辑栏目后，会在这里显示。</p>}
          </section>
        </div>
        <aside className="studio-inbox">
          <header><h2>待审核 <span>{count}</span></h2>
            <Link href="/dashboard/comments" aria-label="审核留言与评论"><ArrowRight /></Link></header>
          {pending.length ? pending.slice(0, 4).map(message => (
            <Link className="studio-message" key={message.id} href="/dashboard/comments">
              <small><MessageCircle size={14} />{message.post_id ? "文章评论" : "留言簿"}</small>
              <span>{message.content}</span>
            </Link>
          )) : <p className="studio-empty">暂时没有待审核的留言。</p>}
          <nav className="studio-index" aria-label="内容概览">
            <h2>内容概览</h2>
            <Link href="/dashboard/posts?view=public"><span>已发布文章</span><strong>{posts.filter(p => p.published && !p.archived).length}</strong></Link>
            <Link href="/dashboard/posts?view=history"><span>历史归档</span><strong>{posts.filter(p => p.published && p.archived).length}</strong></Link>
            <Link href="/dashboard/posts?view=drafts"><span>草稿与修订</span><strong>{drafts.length}</strong></Link>
            {reviewCount !== undefined && <Link href="/dashboard/reviews" prefetch={false}><span>待审稿件</span><strong>{reviewCount}</strong></Link>}
            <Link href="/dashboard/stats"><span>访问统计</span><ArrowRight size={16} /></Link>
          </nav>
        </aside>
      </div>
    </div>
  )
}
