import type { Metadata, Viewport } from "next";
import "@fontsource/instrument-serif/latin-400.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource-variable/pixelify-sans";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { AppProviders } from "@/app/providers";
import { siteConfig } from "@/lib/site-config";
import { SiteChrome } from "@/components/layout/site-chrome";
import { THEME_INIT_SCRIPT } from "@/features/settings/theme-init";

export const metadata: Metadata = {
  metadataBase: siteConfig.url,
  manifest: "/blog.webmanifest",
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`
  },
  description: siteConfig.description,
  openGraph: {
    type: "website",
    locale: "zh_CN",
    siteName: siteConfig.name,
    title: siteConfig.name,
    description: siteConfig.description,
    url: "/",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "white" },
    { media: "(prefers-color-scheme: dark)", color: "black" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script
          id="theme-init"
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }}
        />
      </head>
      <body className="min-h-screen bg-[#fafafa] dark:bg-[#050505] text-neutral-900 dark:text-neutral-100 selection:bg-black selection:text-white dark:selection:bg-white dark:selection:text-black antialiased flex flex-col font-sans">
        <AppProviders>
          <SiteChrome>{children}</SiteChrome>
          <Toaster />
        </AppProviders>
      </body>
    </html>
  );
}
