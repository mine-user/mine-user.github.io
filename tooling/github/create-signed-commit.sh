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

# 大文件（如 1000 首的 Jamendo 快照）的 base64 内容不能作为 argv 传给 jq：
# 单个参数超过 MAX_ARG_STRLEN（128 KiB）时 execve 会直接失败（Argument list too long）。
# 因此内容与中间结果一律走临时文件 + --rawfile / --slurpfile，只有小字段用 --arg。
work_dir="$(mktemp -d)"
trap 'rm -rf "$work_dir"' EXIT

files_json="$work_dir/files.json"
printf '[]\n' > "$files_json"

index=0
for file in "$@"; do
  if [[ ! -f "$file" ]]; then
    echo "文件不存在: $file" >&2
    exit 1
  fi

  index=$((index + 1))
  relative_path="${file#./}"
  encoded="$work_dir/contents-$index.b64"
  base64 -w0 "$file" > "$encoded"

  jq -c \
    --arg path "$relative_path" \
    --rawfile contents "$encoded" \
    '. + [{ path: $path, contents: $contents }]' \
    "$files_json" > "$work_dir/files-next.json"
  mv "$work_dir/files-next.json" "$files_json"
done

request_json="$work_dir/request.json"
jq -nc \
  --arg query 'mutation($input: CreateCommitOnBranchInput!) { createCommitOnBranch(input: $input) { commit { oid } } }' \
  --arg repository "$GITHUB_REPOSITORY" \
  --arg branch "$branch" \
  --arg expected_head_oid "$expected_head_oid" \
  --arg message "$commit_message" \
  --slurpfile files "$files_json" \
  '{
    query: $query,
    variables: {
      input: {
        branch: {
          repositoryNameWithOwner: $repository,
          branchName: $branch
        },
        message: { headline: $message },
        fileChanges: { additions: $files[0] },
        expectedHeadOid: $expected_head_oid
      }
    }
  }' > "$request_json"

response="$work_dir/response.json"
gh api graphql --input "$request_json" > "$response"

commit_oid="$(jq -r '.data.createCommitOnBranch.commit.oid // empty' "$response")"

if [[ -z "$commit_oid" ]]; then
  echo "GitHub GraphQL 未返回提交 OID：" >&2
  cat "$response" >&2
  exit 1
fi

printf '%s\n' "$commit_oid"
