import type { Metadata } from "next";
import "@fontsource-variable/geist";
import { AboutHero } from "@/features/about/components/about-hero";

export const metadata: Metadata = {
  title: "关于 SuziJay",
  description:
    "你好，我是 SuziJay。写代码，偶尔也写点 Bug，再做些顺手的小东西。",
};

export default function AboutPage() {
  return <AboutHero />;
}
