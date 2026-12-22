import { matching, type TextKind, textKindOf } from "code-checks/values/text";

const WHAT_GIT_REFUSES_IN_A_BRANCH =
  /[\0-\x20\x7f~^:?*[\\]|\.\.|\/\/|@\{|^[-/]|[./]$|(?:^|\/)\.|\.lock(?:\/|$)|^(?:HEAD)?$/;

export const commit = textKindOf(
  ["commit"],
  matching(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/),
);

export type Commit = TextKind<typeof commit>;

export const branch = textKindOf(["branch"], {
  holds: (text) => !WHAT_GIT_REFUSES_IN_A_BRANCH.test(text),
});

export type Branch = TextKind<typeof branch>;
