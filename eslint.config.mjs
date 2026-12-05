import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import commentBaseline from "./config/comment-baseline.json" with { type: "json" };
import local from "./eslint-rules/no-comments.mjs";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='console'] MemberExpression[object.object.name='process'][object.property.name='env']",
          message: "Do not log process.env values. Use logStructured and log key presence only.",
        },
      ],
    },
  },
  {
    plugins: { local },
    rules: { "local/no-comments": ["error", { baseline: commentBaseline }] },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    ".claude/**",
    "evals/**",
  ]),
]);

export default eslintConfig;
