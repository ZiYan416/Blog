import { blogTitle } from '../../../src/features/reader/titles'

export const locales = ['zh', 'en', 'ja'] as const
export type Locale = typeof locales[number]
export const lang = { zh:'zh-CN', en:'en', ja:'ja' }
export const languages = { zh:'简体中文', en:'English', ja:'日本語' }
export const sections = ['notes', 'gallery', 'friends', 'guestbook'] as const
export const routes = () => locales.map(locale => ({
  params: { lang: locale === 'zh' ? undefined : locale }, props: { locale },
}))
export const localPath = (locale: Locale, path: string) => locale === 'zh' ? path : '/' + locale + path
export const text = {
  zh: {
    message:'想说的话', siteName:'站点名称', siteUrl:'站点网址', siteDescription:'一句话简介', confirm:'确认留言', preview:'预览留言', cancelReply:'取消回复',
    pending:'留言已提交，审核通过后公开显示。', sent:'留言已发布，稍后会出现在这里。', needJs:'留言需要开启 JavaScript。', invalidSite:'请填写有效的 HTTPS 网站地址。',
    blogTitle:blogTitle.zh, description:'Suzi Jay 的技术文章、开发笔记和生活随笔。', skip:'跳到正文', home:'博客首页',
    navigation:'主导航', posts:'文章', notes:'碎片', gallery:'相册', friends:'友人', guestbook:'留言簿',
    more:'更多', mainSite:'个人主页', images:'图床', status:'状态监控', language:'切换语言', theme:'切换深浅色',
    classic:'经典版', top:'回到顶部', illustration:'一只猫坐在书上，和望远镜一起仰望月牙。',
    noRecent:'最近还没有新文章。', noPosts:'还没有发布文章。', browseHistory:'浏览历史归档',
    history:'历史归档', noHistory:'还没有归档文章。',
    recent:'最近文章', all:'全部文章', tags:'标签', allTags:'全部标签', year:'按年浏览', featured:'精选',
    search:'搜索文章', query:'搜索标题、标签与正文', years:'全部年份', js:'全文搜索需要 JavaScript。你也可以直接浏览下方的文章。',
    empty:'没有找到匹配的文章。', reset:'清空筛选', loading:'正在加载全文索引…', failed:'暂时无法搜索正文，仍可按标题和标签查找。',
    count:'{n} 篇', duration:'约 {n} 分钟', readCount:'累计阅读', machine:'本文由机器翻译，可能存在错误。', viewSource:'查看中文原文', original:'中文原文', toc:'文章目录', subsections:'小节', adjacent:'相邻文章', prev:'上一篇', next:'下一篇',
    cover:'查看文章封面', zoom:'查看大图', closeZoom:'关闭大图', code:'代码', copy:'复制', copied:'已复制', select:'已选中，请手动复制',
    interaction:'文章互动', comments:'评论留言', share:'分享', tip:'赞赏', close:'关闭', retry:'重试', viewClassic:'前往经典版',
    outboundTitle:'即将访问站外链接', outboundWarning:'请核对目标网址，注意个人信息和数据安全。不要在陌生网站输入密码或验证码。',
    outboundCancel:'取消', outboundContinue:'继续访问',
    commentClassic:'前往经典版留言', wait:'正在加载…', slow:'加载较慢，可以重试或前往经典版。',
    localAdmin:'管理台', localSubmit:'发送留言', localModeration:'留言与回复通过审核后公开。', localFailure:'暂时无法发送，请稍后再试。',
    sampleNotes:'选自已公开的文章', sampleAlbums:'取自已有文章封面', sampleSites:'我的站点', sampleGuest:'仅供预览，内容不会发送。',
    notesLead:'没写成长文的几句话。', galleryLead:'按下快门，留住一些片刻。', friendsLead:'去朋友的小站坐坐。', guestbookLead:'路过这里，留句话吧。',
    source:'读原文', covers:'文章封面', previousPhoto:'上一张', nextPhoto:'下一张', photo:'照片', apply:'申请友链',
    exchange:'也有自己的小站？', copySite:'复制本站信息', siteCopied:'已复制本站信息', siteInfo:'本站信息',
    write:'写留言', reply:'回复', noMessages:'还没有留言。欢迎来写第一条。', moderation:'登录后可以留言或回复，审核通过后公开显示。', guestError:'暂时没能读到留言。', guestPreview:'留言和回复会显示在这里。', friendHelp:'请留下站名、网址和一句话简介。请勿填写私人联系方式。', visitor:'访客',
    missingTitle:'没有找到这个页面', missingHint:'链接可能有误，或内容已经搬走了。', backHome:'回首页',
    notesEmpty:'还没有发布碎片。', galleryEmpty:'相册里还没有照片。', friendsEmpty:'还没有添加友人链接。', guestbookEmpty:'留言簿暂未开放。',
  },
  en: {
    message:'Your message', siteName:'Site name', siteUrl:'Site URL', siteDescription:'Short description', confirm:'Review message', preview:'Preview message', cancelReply:'Cancel reply',
    pending:'Submitted for review.', sent:'Published. Your message will appear shortly.', needJs:'Enable JavaScript to use the guestbook.', invalidSite:'Enter a valid HTTPS website address.',
    blogTitle:blogTitle.en, description:'Technical articles, development notes and personal essays by Suzi Jay.', skip:'Skip to content', home:'Blog home',
    navigation:'Navigation', posts:'Posts', notes:'Notes', gallery:'Gallery', friends:'Friends', guestbook:'Guestbook',
    more:'More', mainSite:'Personal site', images:'Image hosting', status:'Status', language:'Language', theme:'Switch theme',
    classic:'Classic', top:'Back to top', illustration:'A cat sits on a stack of books beside a telescope, looking up at the crescent moon.',
    noRecent:'No recent posts.', noPosts:'No posts yet.', browseHistory:'Browse the archive',
    history:'Archive', noHistory:'No archived posts yet.',
    recent:'Recent posts', all:'All posts', tags:'Tags', allTags:'All tags', year:'Browse by year', featured:'Featured',
    search:'Search posts', query:'Search titles, tags and text', years:'All years', js:'Full-text search requires JavaScript. You can still browse all posts below.',
    empty:'No posts match your search.', reset:'Clear filters', loading:'Loading the search index…', failed:'Full text is unavailable. You can still search titles and tags.',
    count:'{n} posts', duration:'{n} min read', readCount:'Total reads', machine:'This machine translation may contain errors.', viewSource:'Read the Chinese original', original:'Chinese original', toc:'Contents', subsections:'Subsections', adjacent:'More posts', prev:'Previous', next:'Next',
    cover:'View cover image', zoom:'Enlarge image', closeZoom:'Close image', code:'Code', copy:'Copy', copied:'Copied', select:'Selected. Copy manually.',
    interaction:'Post actions', comments:'Comments', share:'Share', tip:'Support', close:'Close', retry:'Retry', viewClassic:'Open classic site',
    outboundTitle:'You’re leaving this site', outboundWarning:'Check the address before sharing personal data. Never enter passwords or verification codes on an unfamiliar site.',
    outboundCancel:'Cancel', outboundContinue:'Continue',
    commentClassic:'Comment on the classic site', wait:'Loading…', slow:'Taking longer than expected. Try again or use the classic site.',
    localAdmin:'Dashboard', localSubmit:'Send message', localModeration:'Messages and replies appear after approval.', localFailure:'Could not send your message. Please try again.',
    sampleNotes:'Excerpts from published posts', sampleAlbums:'Existing post covers', sampleSites:'My sites', sampleGuest:'Messages stay in this browser tab.',
    notesLead:'A few thoughts between posts.', galleryLead:'Little moments caught on camera.', friendsLead:'A few stops worth making.', guestbookLead:'Thanks for dropping by. Say hello!',
    source:'Read post', covers:'Post covers', previousPhoto:'Previous photo', nextPhoto:'Next photo', photo:'Photo', apply:'Request a link exchange',
    exchange:'Have a site of your own?', copySite:'Copy site details', siteCopied:'Site details copied', siteInfo:'Site details',
    write:'Leave a message', reply:'Reply', noMessages:'Be the first to leave a message.', moderation:'Sign in to write or reply. Messages are public once approved.', guestError:'Messages are unavailable right now.', guestPreview:'Messages and replies will appear here.', friendHelp:'Share your site name, URL and a short description. Leave out personal contact details.', visitor:'Visitor',
    missingTitle:'Page not found', missingHint:'The link might be wrong or the page may have moved.', backHome:'Home',
    notesEmpty:'No notes yet.', galleryEmpty:'No photos yet.', friendsEmpty:'No links yet.', guestbookEmpty:'The guestbook is not open yet.',
  },
  ja: {
    message:'メッセージ', siteName:'サイト名', siteUrl:'URL', siteDescription:'ひとこと紹介', confirm:'内容を確認', preview:'プレビュー', cancelReply:'返信をやめる',
    pending:'送信しました。承認後に公開されます。', sent:'公開しました。まもなく反映されます。', needJs:'ゲストブックには JavaScript が必要です。', invalidSite:'有効な HTTPS の URL を入力してください。',
    blogTitle:blogTitle.ja, description:'Suzi Jay の技術記事、開発メモ、日々の随筆。', skip:'本文へ', home:'ブログのホーム',
    navigation:'メニュー', posts:'記事', notes:'ひとこと', gallery:'写真', friends:'友人', guestbook:'ゲストブック',
    more:'その他', mainSite:'ホームページ', images:'画像ホスティング', status:'稼働状況', language:'言語を選択', theme:'テーマを切り替える',
    classic:'旧版', top:'ページ上部へ', illustration:'本の上に座り、望遠鏡の隣で三日月を見上げる猫。',
    noRecent:'最近の記事はありません。', noPosts:'まだ記事はありません。', browseHistory:'過去の記事を見る',
    history:'過去の記事', noHistory:'アーカイブされた記事はまだありません。',
    recent:'最近の記事', all:'記事一覧', tags:'タグ', allTags:'タグ一覧', year:'年別に読む', featured:'おすすめ',
    search:'記事を検索', query:'タイトル・タグ・本文を検索', years:'すべての年', js:'全文検索には JavaScript が必要です。下の記事一覧からもお読みいただけます。',
    empty:'該当する記事がありません。', reset:'絞り込みを解除', loading:'検索データを読み込んでいます…', failed:'現在、全文検索は利用できません。タイトルとタグで検索できます。',
    count:'{n} 件', duration:'約 {n} 分', readCount:'累計閲覧数', machine:'この記事は機械翻訳のため、誤りが含まれる場合があります。', viewSource:'中国語の原文を読む', original:'中国語の原文', toc:'目次', subsections:'小見出し', adjacent:'前後の記事', prev:'前の記事', next:'次の記事',
    cover:'記事のカバー画像を表示', zoom:'画像を拡大', closeZoom:'画像を閉じる', code:'コード', copy:'コピー', copied:'コピーしました', select:'選択済みです。手動でコピーしてください。',
    interaction:'記事の操作', comments:'コメント', share:'共有', tip:'応援する', close:'閉じる', retry:'再試行', viewClassic:'旧版を開く',
    outboundTitle:'外部サイトに移動します', outboundWarning:'リンク先を確認し、個人情報の取り扱いにご注意ください。見慣れないサイトではパスワードや認証コードを入力しないでください。',
    outboundCancel:'キャンセル', outboundContinue:'サイトを開く',
    commentClassic:'旧版でコメントする', wait:'読み込み中…', slow:'時間がかかっています。再試行するか、旧版を開いてください。',
    localAdmin:'管理画面', localSubmit:'送信する', localModeration:'メッセージと返信は承認後に公開されます。', localFailure:'送信できませんでした。もう一度お試しください。',
    sampleNotes:'公開済みの記事から抜粋', sampleAlbums:'記事のカバー画像を使用', sampleSites:'自分のサイト', sampleGuest:'入力内容は送信されません。',
    notesLead:'記事にするほどでもない、日々のメモ。', galleryLead:'シャッターを切った瞬間の記録。', friendsLead:'友人のサイトをのぞいてみてください。', guestbookLead:'よかったら、ひとことどうぞ。',
    source:'記事を読む', covers:'記事のカバー', previousPhoto:'前の写真', nextPhoto:'次の写真', photo:'写真', apply:'相互リンクを申し込む',
    exchange:'ご自身のサイトをお持ちですか？', copySite:'サイト情報をコピー', siteCopied:'コピーしました', siteInfo:'サイト情報',
    write:'メッセージを書く', reply:'返信', noMessages:'最初のメッセージをどうぞ。', moderation:'ログインすると投稿や返信ができます。承認後に公開されます。', guestError:'メッセージを取得できませんでした。', guestPreview:'ここにメッセージと返信が表示されます。', friendHelp:'サイト名、URL、短い紹介文をご記入ください。個人の連絡先は書かないでください。', visitor:'ゲスト',
    missingTitle:'ページが見つかりません', missingHint:'URLが間違っているか、ページが移動した可能性があります。', backHome:'ホームへ',
    notesEmpty:'まだ投稿はありません。', galleryEmpty:'写真はまだありません。', friendsEmpty:'リンクはまだありません。', guestbookEmpty:'ゲストブックは準備中です。',
  },
}
export function countLabel(locale: Locale, count: number) {
  if (locale === 'en' && count === 1) return '1 post'
  return text[locale].count.replace('{n}', String(count))
}

const tagLabels: Record<string, [string,string]> = {
  '分享':['Sharing','シェア'], '技术':['Tech','技術'], '教程':['Guides','チュートリアル'],
  '生活':['Life','暮らし'], '随笔':['Essays','随筆'], '学习':['Learning','学習'], '天选笔记本':['ASUS TUF','ASUS TUF'],
}
export function tagName(locale: Locale, name: string) {
  if (locale === 'zh') return name
  return tagLabels[name]?.[locale === 'en' ? 0 : 1] ?? name
}
