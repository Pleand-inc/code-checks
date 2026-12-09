if [ "$(git rev-parse --path-format=absolute --git-dir)" = "$(git rev-parse --path-format=absolute --git-common-dir)" ]; then
  echo "A commit in the main checkout is refused. Make a worktree as rules/git.md says." >&2
  exit 1
fi
