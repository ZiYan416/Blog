"use client";

import { usePathname } from "next/navigation";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { SiteLoader } from "@/components/layout/site-loader";
import { DataSaverNotice } from "@/features/settings/components/data-saver-notice";

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith("/admin/") || pathname === "/dashboard" || pathname.startsWith("/dashboard/") ||
    pathname === "/auth/login" || pathname === "/auth/reset-password") return children;
  if (pathname.startsWith("/interact/")) return <main>{children}</main>;

  const isImmersivePage = pathname === "/about";

  return (
    <>
      <SiteLoader />
      <Navbar />
      <main className="flex flex-1 flex-col">{children}</main>
      {!isImmersivePage && <Footer />}
      <DataSaverNotice />
    </>
  );
}
