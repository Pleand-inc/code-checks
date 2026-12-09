import { RuleConfigSeverity, type UserConfig } from "@commitlint/types";

const config = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [
      RuleConfigSeverity.Error,
      "always",
      [
        "build",
        "chore",
        "ci",
        "devops",
        "docs",
        "feat",
        "fix",
        "infra",
        "perf",
        "refactor",
        "release",
        "revert",
        "style",
        "test",
      ],
    ],
    "header-max-length": [RuleConfigSeverity.Error, "always", 72],
    "subject-empty": [RuleConfigSeverity.Error, "never"],
    "subject-case": [RuleConfigSeverity.Error, "always", "lower-case"],
    "subject-full-stop": [RuleConfigSeverity.Error, "never", "."],
    "scope-case": [RuleConfigSeverity.Error, "always", "lower-case"],
    "body-max-line-length": [RuleConfigSeverity.Error, "always", 100],
    "type-empty": [RuleConfigSeverity.Error, "never"],
  },
} satisfies UserConfig;

export default config;
