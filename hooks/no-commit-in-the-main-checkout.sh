outer="$(git rev-parse --show-superproject-working-tree)"
while [ -n "$outer" ]; do
  unset GIT_DIR GIT_COMMON_DIR
  cd "$outer"
  outer="$(git rev-parse --show-superproject-working-tree)"
done
if [ "$(git rev-parse --path-format=absolute --git-dir)" = "$(git rev-parse --path-format=absolute --git-common-dir)" ]; then
  echo "A commit in the main checkout is refused. Make a worktree as rules/git.md says." >&2
  exit 1
fi
