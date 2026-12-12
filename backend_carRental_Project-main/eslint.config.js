// ESLint configuration for the backend (static analysis, Phase C).
// Besides the recommended bug-finding rules, it reports common code smells:
// long methods, high complexity, long parameter lists and deep nesting.
import js from "@eslint/js";
import globals from "globals";

export default [
    { ignores: ["node_modules/", "coverage/", "jsdoc-out/"] },
    js.configs.recommended,
    {
        files: ["**/*.js"],
        languageOptions: {
            ecmaVersion: 2024,
            sourceType: "module",
            globals: { ...globals.node },
        },
        rules: {
            "max-lines-per-function": ["warn", { max: 30, skipBlankLines: true, skipComments: true }],
            complexity: ["warn", 10],
            "max-params": ["warn", 4],
            "max-depth": ["warn", 4],
        },
    },
    {
        // Test files are long lists of cases by design.
        files: ["tests/**/*.js"],
        rules: { "max-lines-per-function": "off", complexity: "off" },
    },
];
