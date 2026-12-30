import { readerOrigin } from "./reader-url";

const DEFAULT_SITE_URL = "http://localhost:3000";

function resolveSiteUrl() {
  const classic = process.env.READER_CLASSIC_ORIGIN?.trim();
  if (classic) return new URL(readerOrigin(classic));

  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  try {
    return new URL(configuredUrl || DEFAULT_SITE_URL);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

export const siteConfig = {
  name: "Jay's Blog",
  description: "用心感受生活的温度，用代码构建数字的花园。",
  url: resolveSiteUrl(),
};

export function absoluteSiteUrl(path = "/") {
  return new URL(path, siteConfig.url).toString();
}
