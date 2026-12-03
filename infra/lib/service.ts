/**
 * サービスごとに違う値
 *
 * ロールのスタックの名前、ロールの名前と信頼の条件は、ここから組み立てる。
 * ほかのスタックは、今のスタックと同じ名前を保つため、名前を各ファイルに直に持つ。
 * `.github/workflows/deploy.yml` の `STACK_PREFIX` は、`stackPrefix` と同じ値にそろえる
 */
export const service = {
  /** サービス名。ロールの名前 `nagiyu-{serviceName}-github-actions-{env}` などに入る */
  serviceName: 'codec-converter',
  /** スタック名の接頭辞。`{stackPrefix}GitHubActions{Dev|Prod}` などになる */
  stackPrefix: 'NagiyuCodecConverter',
  /** GitHub のリポジトリ */
  repository: 'nagiyu/codec-converter',
  // GitHub が出す OIDC トークンの sub に、オーナーとリポジトリの ID が入るため
  /** GitHub のオーナー (nagiyu) の ID */
  ownerId: 153594832,
  /** GitHub のリポジトリの ID。`gh api repos/{owner}/{repo} --jq .id` で分かる */
  repositoryId: 1481593042,
} as const;
