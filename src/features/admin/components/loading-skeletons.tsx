export function StudioLoading() {
  return <section className="studio-page studio-loading" role="status" aria-busy="true">
    <span className="sr-only">正在加载内容…</span>
    <div aria-hidden="true" />
    {[1, 2, 3, 4].map(line => <p key={line} aria-hidden="true"><i /><i /></p>)}
  </section>
}
