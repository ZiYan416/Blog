import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: ["src/components/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/app/**", "@/features/**", "@/server/**"],
              message:
                "共享 UI 必须保持领域无关；业务组合请放入 src/features 或 src/components/layout。",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/features/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/app/**"],
              message:
                "Feature 不应反向依赖 App Router；请把业务逻辑移入对应 feature，再由路由层组合。",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["src/server/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/app/**", "@/components/**", "@/hooks/**"],
              message: "服务端模块不得依赖路由层或客户端 UI/Hooks。",
            },
          ],
        },
      ],
    },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    "studio-demo/.next/**", "studio-demo/.local/**", "studio-demo/public/**", "studio-demo/next-env.d.ts",
    // Default ignores of eslint-config-next:
    ".next/**",
    ".wrangler/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "public/_astro/**",
    "reader/.astro/**",
    "reader/.cache/**",
    "reader/dist/**",
    "reader/node_modules/**",
  ]),
]);

export default eslintConfig;
