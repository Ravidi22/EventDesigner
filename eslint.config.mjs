import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const noUiEmDashRule = {
  meta: {
    type: "suggestion",
    docs: {
      description: "Disallow em-dashes (—) in user-facing strings and JSX text; allow standalone empty-cell placeholder \"—\".",
    },
    messages: {
      noEmDash: "Avoid em-dash (—) in UI copy; use a hyphen (-), comma, colon, or parentheses instead.",
    },
    schema: [],
  },
  create(context) {
    function check(node, value) {
      if (typeof value !== "string" || !value.includes("\u2014")) return;
      if (value.trim() === "\u2014") return;
      context.report({ node, messageId: "noEmDash" });
    }
    return {
      Literal(node) {
        if (typeof node.value === "string") check(node, node.value);
      },
      TemplateElement(node) {
        check(node, node.value.raw);
      },
      JSXText(node) {
        check(node, node.value);
      },
    };
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    ".open-next/**",
    ".wrangler/**",
    "next-env.d.ts",
    // Claude Code's own folder: skill scripts, and the agents' worktrees — each a whole other checkout
    // of this repo that `eslint .` in the main checkout would otherwise lint again.
    ".claude/**",
  ]),
  {
    rules: {
      // `const { secret: _s, ...rest } = row` is how this codebase drops a key; an underscore says so.
      "@typescript-eslint/no-unused-vars": [
        "warn",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          destructuredArrayIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    // The two hand-tuned canvas hosts. The camera is a transform, not state: the view lives in a
    // ref, written per frame and read in render on purpose, and every node reaches this render's
    // handlers through `hostRef`/`latest` (CLAUDE.md, "The camera is a transform, not state" and
    // "Every drag is startPointerGesture"). The React Compiler's rules cannot tell that design from
    // a mistake, and one silenced finding only lets the compiler reach the next one, so the compiler
    // family is off for these two files only. exhaustive-deps and everything else still apply.
    files: ["components/plan-canvas.tsx", "app/(app)/studio/studio-screen.tsx"],
    rules: {
      "react-hooks/refs": "off",
      "react-hooks/immutability": "off",
      "react-hooks/preserve-manual-memoization": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
  {
    // UI copy uses no em-dash (PR #45): " - " or " (aside) ". A lone "—" (an empty cell) is allowed;
    // a string that is DATA keeps its dash with a line-level disable and the reason
    // (docs/decisions/ui-design-system.md, "UI copy uses no em-dash").
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.{ts,tsx}"],
    ignores: ["**/*.check.ts"],
    plugins: {
      local: {
        rules: {
          "no-ui-em-dash": noUiEmDashRule,
        },
      },
    },
    rules: {
      "local/no-ui-em-dash": "error",
    },
  },
]);

export default eslintConfig;
