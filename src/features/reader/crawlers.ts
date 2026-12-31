// Search and user-requested fetches inherit the common rules, including the
// private paths. An extra Allow-only group would discard those restrictions.
export const crawlerRules = [
  {
    userAgent: "*",
    allow: "/",
    disallow: ["/dashboard", "/admin", "/profile", "/auth/", "/api/", "/interact/", "/search-index/"],
  },
  {
    userAgent: ["GPTBot", "ClaudeBot", "Applebot-Extended"],
    disallow: ["/"],
  },
]

export function readerRobots(site: string) {
  const groups = crawlerRules.map(rule => [
    ...[rule.userAgent].flat().map(agent => "User-agent: " + agent),
    ...(rule.allow ? ["Allow: " + rule.allow] : []),
    ...rule.disallow.map(path => "Disallow: " + path),
  ].join("\n"))
  return [...groups, "Sitemap: " + site + "/sitemap.xml\n"].join("\n\n")
}
