import { describe, expect, it } from "vitest";
import { calculateReadingTime } from "../src/lib/markdown";
import { getPostExcerpt, manualExcerpt } from "../src/features/posts/reading";
import {
  insertMarkdownBlocks,
  normalizeMarkdownBlockBoundaries,
} from "../src/features/posts/markdown-normalization";

describe("markdown helpers", () => {
  it("removes common Markdown syntax from excerpts", () => {
    expect(getPostExcerpt("# 标题\n这是 **正文** 和 [链接](https://example.com)")).toBe(
      "这是 正文 和 链接"
    );
  });

  it("starts at the lead, not headings, screenshots, raw URLs, examples or a following section", () => {
    const source = [
      "![图注](https://example.org/image.png)## 背景",
      "<img src='cover.jpg' alt='封面'>",
      "~~~sh\ncurl example.org\n~~~",
      "<pre>output</pre>",
      "https://example.org",
      "这里是 **第一段**，关于 [手表](https://example.org)。",
      "这是第二段。<script>doNotInclude()</script>",
      "# 另一个小节",
      "更多内容",
    ].join("\n\n");
    expect(getPostExcerpt(source)).toBe("这里是 第一段，关于 手表。 这是第二段。");
    expect(getPostExcerpt("# 图集\n\n![图注](a.png)\n\n~~~\nexample\n~~~")).toBe("");
  });

  it("keeps complete sentences when possible and never splits a surrogate pair", () => {
    const first = "今天天气晴。".repeat(12);
    expect(getPostExcerpt(first + "云".repeat(180))).toBe(first);
    expect(getPostExcerpt("月".repeat(148) + "🌛🌛🌛")).toBe("月".repeat(148) + "🌛…");
  });

  it("recognizes a generated lead on reopen and preserves a different saved description", () => {
    const source = "## 背景\n\n文章导语";
    expect(manualExcerpt(source, "文章导语")).toBe("");
    expect(manualExcerpt(source, " 另写的摘要 ")).toBe("另写的摘要");
    expect(manualExcerpt(source, null)).toBe("");
  });

  it("returns a minimum one-minute reading time for non-empty content", () => {
    expect(calculateReadingTime("简短内容")).toBe("1 分钟阅读");
  });

  it("separates a heading that was serialized directly after an image", () => {
    expect(
      normalizeMarkdownBlockBoundaries("![配图](https://example.com/a.png)## 标题")
    ).toBe("![配图](https://example.com/a.png)\n\n## 标题");
  });

  it("does not rewrite image-like text inside fenced or inline code", () => {
    const content = [
      "```markdown",
      "![配图](https://example.com/a.png)## 示例",
      "```",
      "`![配图](https://example.com/a.png)## 示例`",
    ].join("\n");
    expect(normalizeMarkdownBlockBoundaries(content)).toBe(content);
  });

  it("inserts image blocks with safe spacing from surrounding Markdown", () => {
    expect(
      insertMarkdownBlocks("前文## 后续标题", 2, 2, ["![配图](image.png)"])
    ).toEqual({
      content: "前文\n\n![配图](image.png)\n\n## 后续标题",
      blockStart: 4,
      blockEnd: 20,
    });
  });
});
