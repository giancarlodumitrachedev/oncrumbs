/** @type {import('stylelint').Config} */
const config = {
  extends: ["stylelint-config-standard", "stylelint-config-css-modules"],
  ignoreFiles: [".next/**", "node_modules/**", "out/**", "build/**", "coverage/**"],
  rules: {
    "selector-class-pattern": "^[a-z][a-zA-Z0-9-]*$",
  },
};

export default config;
