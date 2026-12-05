import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Keys must never reach a log line. Log the key's presence (Boolean(...)) at most.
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
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Agent worktrees hold full copies of the app and must not be linted here.
    ".claude/**",
    // Hidden probe tests for the agent-text eval import files that only exist in eval replicas.
    "evals/**",
  ]),
]);

export default eslintConfig;
