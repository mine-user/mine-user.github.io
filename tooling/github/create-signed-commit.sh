#!/usr/bin/env bash
# 通过 GitHub GraphQL createCommitOnBranch 提交文件。
# GitHub 会用 web-flow 签名自动标记为 Verified，适合无法持有 GPG/SSH 私钥的 CI。
#
# 用法：
#   create-signed-commit.sh <branch> <expected-head-oid> <commit-message> <file>...
#
# 输出：新提交的完整 OID。

set -euo pipefail

if [[ $# -lt 4 ]]; then
  echo "用法: $0 <branch> <expected-head-oid> <commit-message> <file>..." >&2
  exit 2
fi

branch="$1"
expected_head_oid="$2"
commit_message="$3"
shift 3

for required_cmd in gh jq base64; do
  command -v "$required_cmd" >/dev/null || {
    echo "缺少依赖命令: $required_cmd" >&2
    exit 1
  }
done

if [[ -z "${GITHUB_REPOSITORY:-}" || -z "${GH_TOKEN:-}" ]]; then
  echo "需要 GITHUB_REPOSITORY 与 GH_TOKEN 环境变量" >&2
  exit 1
fi

files_json='[]'
for file in "$@"; do
  if [[ ! -f "$file" ]]; then
    echo "文件不存在: $file" >&2
    exit 1
  fi

  relative_path="${file#./}"
  contents="$(base64 -w0 "$file")"
  files_json="$(
    jq -c \
      --arg path "$relative_path" \
      --arg contents "$contents" \
      '. + [{ path: $path, contents: $contents }]' \
      <<<"$files_json"
  )"
done

input_json="$(
  jq -nc \
    --arg repository "$GITHUB_REPOSITORY" \
    --arg branch "$branch" \
    --arg expected_head_oid "$expected_head_oid" \
    --arg message "$commit_message" \
    --argjson files "$files_json" \
    '{
      branch: {
        repositoryNameWithOwner: $repository,
        branchName: $branch
      },
      message: { headline: $message },
      fileChanges: { additions: $files },
      expectedHeadOid: $expected_head_oid
    }'
)"

request_json="$(
  jq -nc \
    --arg query 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }' \
    --argjson input "$input_json" \
    '{ query: $query, variables: { input: $input } }'
)"

response="$(gh api graphql --input - <<<"$request_json")"
commit_oid="$(jq -r '.data.createCommitOnBranch.commit.oid // empty' <<<"$response")"

if [[ -z "$commit_oid" ]]; then
  echo "GitHub GraphQL 未返回提交 OID：" >&2
  printf '%s\n' "$response" >&2
  exit 1
fi

printf '%s\n' "$commit_oid"
