/**
 * 一键发布前端静态站
 *
 *   npm run deploy             本地构建 → 推送到服务器裸仓库 → 服务器钩子发布到 Nginx 静态目录
 *   npm run deploy -- --force  产物跟上一次完全一样时，也强制重发一次
 *   npm run deploy -- --dry-run  只演练到「推送」这一步，不真的推到服务器、线上不变
 *
 * 与后端（InsightAction / StaticTool Backend）的区别，以及为什么在本地构建：
 *   后端钩子在服务器上 `npm install`（运行时依赖，几十 MB，服务器扛得住）；
 *   前端要跑 Vite 构建（devDependencies + 打包，内存占用高），而线上机器只有 1.8G 内存
 *   且已被 statictool-api 占用，构建有 OOM 风险、还会拖慢线上接口。
 *   所以前端只在本地构建，推上去的是构建产物（dist）。
 *   回滚仍然以源码为准：改源码 → 重新 npm run deploy。
 *
 * 产物怎么送：dist 先同步到 .deploy/（一个只装构建产物的独立 git 仓库，已在 .gitignore 里），
 * 由它提交并 push。保留独立仓库是为了「推送是增量的」——Vite 的 chunk 名带内容哈希，
 * 内容没变的 chunk 路径与内容都不变，git 不会重传。
 */
import { execFileSync, execSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')
const STAGE = join(ROOT, '.deploy')
const BRANCH = 'main'
const FORCE = process.argv.slice(2).includes('--force')
const DRY = process.argv.slice(2).includes('--dry-run')

function log(msg) {
  console.log(`[deploy] ${msg}`)
}
function fail(msg) {
  console.error(`[deploy] 中止：${msg}`)
  process.exit(1)
}
function git(args, cwd = ROOT) {
  return execFileSync('git', args, { cwd, encoding: 'utf8' })
}
function gitOut(args, cwd = ROOT) {
  return git(args, cwd).trim()
}
/** 读配置/状态这类「可能失败属正常」的查询（例如没配 user.email 时 git config 会非零退出） */
function gitTry(args, cwd = ROOT) {
  try {
    return git(args, cwd).trim()
  } catch {
    return ''
  }
}
function stamp() {
  return new Date().toLocaleString('sv-SE') // 形如 2026-09-29 14:23:45
}

// ---------- 0. 远端 ----------
const remotes = gitOut(['remote']).split(/\r?\n/)
if (!remotes.includes('deploy')) {
  fail(
    '没有名为 deploy 的远端。一次性配置：\n' +
      '  git remote add deploy root@wellwin.top:/www/git/staticweb.git\n' +
      '   然后 git ls-remote deploy 验证连通（详见 DEPLOY.md）'
  )
}
const remoteUrl = gitOut(['remote', 'get-url', 'deploy'])

// 工作区是否有未提交改动：有也照发（发的是你眼前这棵工作区），但要说清楚
const dirty = gitTry(['status', '--porcelain'])
const srcSha = gitOut(['rev-parse', '--short', 'HEAD'])
if (dirty) {
  const n = dirty.split(/\r?\n/).length
  log(`注意：工作区有 ${n} 处未提交改动，本次发布的就是这棵工作区（源码提交号 ${srcSha} 仅作对照）`)
}

// ---------- 1. 构建 ----------
log('1/4 构建 dist ...')
try {
  execSync('npm run build', { cwd: ROOT, stdio: 'inherit' })
} catch {
  fail('构建失败（原因见上面的输出）。没有构建产物就不会发布，线上保持原样')
}

// ---------- 2. 产物自检 ----------
if (!existsSync(join(DIST, 'index.html'))) {
  fail('构建产物里没有 dist/index.html，中止发布')
}
const html = readFileSync(join(DIST, 'index.html'), 'utf8')
const entry = html.match(/\/staticTool\/assets\/(index-[A-Za-z0-9_-]+\.js)/)?.[1]
if (entry) {
  if (!existsSync(join(DIST, 'assets', entry))) {
    fail(`dist/index.html 引用的 ${entry} 不在 dist/assets 里，中止发布`)
  }
  log(`2/4 产物自检通过（入口 ${entry}）`)
} else {
  log('2/4 产物自检通过（未能从 index.html 解析出入口文件名，跳过入口校验）')
}

// ---------- 3. 同步到 .deploy/ 暂存仓库 ----------
if (!existsSync(join(STAGE, '.git'))) {
  mkdirSync(STAGE, { recursive: true })
  git(['init'], STAGE)
  git(['symbolic-ref', 'HEAD', `refs/heads/${BRANCH}`], STAGE)
  git(['config', 'user.email', gitTry(['config', 'user.email']) || 'deploy@local'], STAGE)
  git(['config', 'user.name', gitTry(['config', 'user.name']) || 'deploy'], STAGE)
  git(['remote', 'add', 'deploy', remoteUrl], STAGE)
  log(`3/4 初始化暂存仓库 .deploy/（remote deploy → ${remoteUrl}）`)
} else {
  const stageRemotes = gitOut(['remote'], STAGE).split(/\r?\n/)
  if (stageRemotes.includes('deploy')) {
    git(['remote', 'set-url', 'deploy', remoteUrl], STAGE)
  } else {
    git(['remote', 'add', 'deploy', remoteUrl], STAGE)
  }
  log('3/4 同步构建产物到 .deploy/')
}

// 构建产物一律按「二进制」处理：不做行尾转换（本机 core.autocrlf=true，不写这条会刷一屏
// CRLF 警告，而且存进去的字节与 dist 不再逐字节相同）。放在 .git/info/attributes 而不是
// 工作区里，是因为这个文件按仓库生效、不会混进构建产物、也不会被下面的清空步骤删掉。
writeFileSync(
  (() => {
    const dir = join(STAGE, '.git', 'info')
    mkdirSync(dir, { recursive: true })
    return join(dir, 'attributes')
  })(),
  '# 由 scripts/deploy.mjs 生成：构建产物不做任何行尾转换\n* -text\n'
)

// 清掉上一版产物（保留 .git），再整份拷入 —— 产物必须与 dist 一模一样，不能有残留
for (const name of readdirSync(STAGE)) {
  if (name === '.git') continue
  rmSync(join(STAGE, name), { recursive: true, force: true })
}
for (const name of readdirSync(DIST)) {
  cpSync(join(DIST, name), join(STAGE, name), { recursive: true })
}

git(['add', '-A'], STAGE)
const staged = gitOut(['status', '--porcelain'], STAGE)
const msg = `deploy ${stamp()} · ${srcSha}${dirty ? '-dirty' : ''}`
if (staged) {
  git(['commit', '--quiet', '-m', msg], STAGE)
} else if (FORCE) {
  // 产物跟上一次一模一样，但就是想让它再过一遍钩子（比如线上目录被人手工动过）
  git(['commit', '--quiet', '--allow-empty', '-m', `${msg} (force)`], STAGE)
  log('产物与上一次发布一致，--force 下仍推一次，让服务器重新发布')
} else {
  // 不在这里提前退出：本地没有新提交，不代表服务器上就有这个提交
  // （上一次推送可能失败过，或者根本还没推过）。继续走 git push，让它自己判断。
  log('产物与上一次发布一致，本地没有新提交')
}

// ---------- 4. 推送 ----------
log(`4/4 推送到 ${remoteUrl} ${DRY ? '（--dry-run 预演，不会真的推送）' : ''}...`)
try {
  const pushArgs = ['push', 'deploy', `HEAD:${BRANCH}`]
  if (DRY) pushArgs.push('--dry-run')
  execFileSync('git', pushArgs, { cwd: STAGE, stdio: 'inherit' })
} catch {
  fail('推送失败（上面的输出是原因）。远端地址用 git remote -v 核对，见 DEPLOY.md 故障排查')
}

if (DRY) {
  log('预演结束：推送链路没有问题，线上没有被改动。确认无误后去掉 --dry-run 正式发布')
} else {
  log('发布完成。线上体检：npm run health')
}
