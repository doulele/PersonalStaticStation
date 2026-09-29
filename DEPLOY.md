# 部署指南 — 前端静态站（PersonalStaticStation）

> 线上：https://wellwin.top/staticTool/
> 静态目录：`/www/wwwroot/wellwin.top_3000/staticTool`（Nginx `location ^~ /staticTool/` 的 alias）
> 裸仓库：`/www/git/staticweb.git`　本地命令：**`npm run deploy`**　体检：`npm run health`

**当前状态：服务器侧已于 2026-09-29 配置完成**（与后端 `statictool.git` 同一套做法：裸仓库 + post-receive 钩子），`npm run deploy` 可直接用。第六节是换服务器时照做的蓝图，不用再跑一遍。

---

## 一、这套发布是怎么走的

```
本地  npm run deploy
 ├─ ① npm run build            → dist/（scripts/clean-dist.mjs 先清空，避免旧 chunk 累积）
 ├─ ② 同步 dist 到 .deploy/    → 一个只装构建产物的独立 git 仓库（已进 .gitignore）
 ├─ ③ 提交并 git push deploy   → 服务器裸仓库 /www/git/staticweb.git
 └─ ④ 服务器 post-receive 钩子 → 检出到静态目录 + 只在构建产物地盘里清旧 chunk
```

**为什么不在服务器上构建（后端是在服务器上装依赖的）**：后端钩子只跑 `npm install --omit=dev`（运行时依赖）；前端要跑 Vite 打包，需要 devDependencies，而线上机器只有 1.9G 内存且已被 `statictool-api` 占用 —— 构建有 OOM 风险，还会拖慢线上接口。所以前端只在本地构建，推上去的是产物。

**代价**：部署的内容是构建产物，不是源码。所以提交信息里带着源码对照：`deploy <时间> · <源码短 sha>[-dirty]`，出问题知道该回滚哪个源码提交。

**为什么用 git 传产物（而不是 scp/tar 直传）**：整份产物只有 169 个文件、7.6 MB，「传得慢」不是问题。用 git 是为了两件事 —— ① 服务器上留着每一版产物的历史，出问题能直接切回某一版（第四节）；② 复用已有的 ssh 通道，脚本里不用放密码。传输本身是增量的：Vite 的 chunk 名带内容哈希，内容没变的文件路径与内容都不变，git 不会重传，只有改过的 chunk 加 `index.html` 会传。

**推上去的是整站快照，不是补丁**：`dist` 每一版都是完整站点，服务器发布后的目录 = 这一版产物 + 目录里原本的非构建产物（下一节）。所以「增量」只体现在传输上，落地的语义是完整替换。

### 前后端是两条独立的流水线

前端 `staticweb.git` 与后端 `statictool.git` 是两个裸仓库、两个钩子、两个 `deploy` 远端，**互不触发**：发前端不会重启后端，发后端也不会动静态目录。它们只是共用同一台服务器、同一条 ssh 通道、同一个域名下的两个 Nginx location（`/staticTool/` 静态、`/staticTool/api/` 反代到 3001）。

```
前端：npm run deploy → staticweb.git  → 钩子检出产物            → /www/wwwroot/wellwin.top_3000/staticTool
后端：npm run deploy → statictool.git → 钩子装依赖 + pm2 reload → /www/wwwroot/node/staticTool（3001）
```

**有依赖关系的改动要注意先后**（典型场景：前端新增调用某个接口）：

| 改动类型 | 顺序 | 反了会怎样 |
|---|---|---|
| 新增接口 | **先发后端，再发前端** | 先发前端的话，页面打开就 404 |
| 删除 / 改接口签名 | **先发前端，再发后端** | 先撤接口会把还在调它的线上前端打坏 |

回滚同理：两边各自回滚，但前端回滚到「依赖旧接口行为」的版本时，要确认后端还在不在那个版本。

还有一处不对称容易踩：**后端推的是已提交的内容**（`git push deploy main`），工作区里没提交的改动不会上线；**前端发的是工作区当前状态**（本地构建），没提交的改动也会被发上去。所以不管发哪边，动手前先 `git status` 看一眼。

---

## 二、日常发布流程

```bash
npm run deploy            # 一条命令：构建 → 推送 → 服务器发布
npm run health            # 体检：线上首页引用的入口 chunk 与本地构建是否一致
git push origin main      # 有空再备份到 GitHub（npm run backup 等价，慢慢推也不挡事）
```

两个开关：

```bash
npm run deploy -- --dry-run   # 预演：只跑到「推送」这一步，线上不变（换机器、换服务器时先跑这个）
npm run deploy -- --force     # 产物跟上一次一模一样时，也强制推一次（比如线上目录被人手工动过）
```

脚本只在本地构建、只改 `.deploy/` 和服务器静态目录，**不会碰源码**。工作区有未提交改动时照发（发的是你眼前这棵树），但会先提示你一声；推送前的工作区状态决定线上是什么，所以发之前先 `git status` 看一眼。

> 还没提交的改动也会被发上去，这是刻意的：发的是「工作区」，不是「HEAD」。想只发已提交的内容，先 stash 或提交。

---

## 三、怎么确认这次部署真的生效了

只看首页能打开不够 —— 那只能说明静态服务活着，说明不了跑的是不是刚推上去的产物。四条判据：

**① 推送输出小。** `git push` 会打印 `Enumerating objects` / `Writing objects`。只改了一个页面时应该是几个对象，而不是整站（说明增量在起作用）。

**② 钩子回显了发布结果。** `git push` 会把服务器端输出带回来（`remote:` 开头）：

```
remote: ---- 发布开始 2026-09-29 08:52:22 ----
remote: 已发布 3310187
remote: ---- 发布完成 2026-09-29 08:52:22 ----
remote: -rw-r--r-- 1 root root 138 Sep 29 08:52  .../staticTool/index.html
```

`index.html` 的时间戳应该是刚才。

**③ 线上与本地构建一致**（最硬的一条）：

```bash
npm run health
```

它拿「本地 `dist/index.html` 引用的入口 chunk 名」和「线上首页引用的入口 chunk 名」对比 —— chunk 名带内容哈希，两边一致 = 线上文件与本地构建逐字节相同。不一致会以退出码 1 结束。

字节级比对也可以直接做（产物推送不做行尾转换，两端字节相同，md5 可以直接比）：

```bash
ssh root@wellwin.top 'md5sum /www/wwwroot/wellwin.top_3000/staticTool/index.html'
certutil -hashfile dist\index.html MD5      # Windows
```

**④ 线上文件与仓库 HEAD 一致**（证明产物到位）：

```bash
ssh root@wellwin.top 'cd /www/wwwroot/wellwin.top_3000/staticTool && git --git-dir=/www/git/staticweb.git --work-tree=. status -s -- index.html assets data favicon.svg default-poster.svg'
```

无输出就是这一版产物与仓库里那份一个字节不差。末尾那几个路径限定是「只看构建的地盘」—— 不带限定跑会多出几行 `??`，那是 `404.html`、`reserve_space.pl` 这类不归构建管的文件，正常现象（见第五节）。出现 ` M ` 才说明有问题。

> Windows 上敲这些命令有个坑：`ssh` 后面整段**用单引号包裹**。双引号会把 `$(...)`、`2>/dev/null`、管道交给 PowerShell 先解释，远程收到的命令是残缺的（表现为 `command not found` 或 `未能找到路径 F:\dev\null`）。

**想知道线上现在是哪一版**（钩子每次都记一行）：

```bash
ssh root@wellwin.top 'tail -5 /www/git/staticweb.git/deploy.log'
```

---

## 四、回滚

回滚以源码为准（和后端一致）：

```bash
git revert <坏掉的提交>      # 或者 git checkout <好提交> -- <文件>
npm run deploy
```

产物历史也在服务器上留着，急的时候可以不重新构建，直接把静态目录切回某一版：

```bash
ssh root@wellwin.top 'git --git-dir=/www/git/staticweb.git log --oneline -10'
ssh root@wellwin.top 'cd /www/wwwroot/wellwin.top_3000/staticTool && git --git-dir=/www/git/staticweb.git --work-tree=. checkout -f <短sha> && git --git-dir=/www/git/staticweb.git --work-tree=. clean -fdx index.html assets data favicon.svg default-poster.svg'
```

第二条只是把文件换成那一版；下次 `npm run deploy` 会再覆盖回来（想让它稳定待着就得回滚源码）。

---

## 五、发布只动哪几块地盘（重要）

静态目录里**不是构建产物**的东西一个都不会被动。钩子只在这些路径上操作：

| 路径 | 是什么 |
|---|---|
| `index.html`、`assets/` | Vite 输出（assets 里是内容哈希命名的 chunk） |
| `data/`、`favicon.svg`、`default-poster.svg` | `public/` 原样拷贝过来的 |

清单维护在钩子里的 `MANAGED=` 那一行（`scripts/deploy-hooks/post-receive`）。**构建产物增减了顶层文件时，这行和本表都要同步改。**

发布分两步：先 `git checkout -f main`（覆盖同名文件；上一版由 git 跟踪、这一版没有的会被删掉），再在 `MANAGED` 那几块地盘里 `git clean -fdx`（清掉不归 git 管的残留 —— Vite 每版换 chunk 文件名，不清会一直攒：2026-09-29 首次发布前 `assets/` 里堆了 5505 个旧 chunk、500 多兆）。

所以下面这些一直安全，不用维护什么名单：

| 目录里的其它东西 | 是什么 |
|---|---|
| `reserve_space.pl` | 主机商/宝塔留下的占位脚本（909 KB） |
| `last-version/` | 手工上传时代留下的旧整站备份 |
| `404.html` | 当初手工传上去的 nginx 默认 404 页（138 字节）。vhost 里**没有任何 `error_page` 引用它**，纯遗留物，可以删 |

唯一的边界：**别把手工文件放进上面那几块地盘**（尤其 `assets/`、`data/`）—— 那里是构建的地盘，会被清掉。放在目录别处就没事。

---

## 六、服务器首次配置（换服务器时照做）

**1. 建裸仓库 + 关掉检出时的行尾转换**

```bash
git --version                              # 没有就 yum install -y git
mkdir -p /www/git
git init --bare /www/git/staticweb.git
mkdir -p /www/git/staticweb.git/info
printf '* -text\n' > /www/git/staticweb.git/info/attributes
```

> 最后两行是保险：2026-09-29 检查过这台机器（`git config --global --get core.autocrlf` 无输出），Linux 默认不转换，所以本来也是逐字节相同的；换机器时若对方配过 `core.autocrlf=true`，不写这两行会把产物检成 CRLF。

**2. 装钩子**

不要手敲（钩子里有 `$` 变量，经 PowerShell 双引号传给 ssh 会被本地展开吞掉），用仓库里那份传上去：

```bash
scp scripts/deploy-hooks/post-receive root@wellwin.top:/www/git/staticweb.git/hooks/post-receive
ssh root@wellwin.top 'chmod +x /www/git/staticweb.git/hooks/post-receive'
```

改过钩子之后，**先在服务器上沙箱演练一遍再发布**（在 /tmp 下用假目录跑两遍，全程不碰线上目录，验证三件事：产物逐字节到位、构建地盘里的旧 chunk 被清掉、目录里不归构建管的文件一个都没被碰）：

```bash
scp scripts/deploy-hooks/selftest.sh root@wellwin.top:/www/git/staticweb.git/hooks/selftest.sh
ssh root@wellwin.top 'sh /www/git/staticweb.git/hooks/selftest.sh'
# 看到 PASS: 产物发布、旧 chunk 清理、非构建文件不受影响，都符合预期 才算钩子没问题
```

**3. 本地加远端**

```bash
git remote add deploy root@wellwin.top:/www/git/staticweb.git
git ls-remote deploy      # 空输出且不报错 = 通了（空仓库本来就没有引用）
```

`origin` 保持指向 GitHub，只作异地备份 —— 服务器不访问 GitHub，它慢或推不上去都不影响发布。

---

## 七、故障排查

| 现象 | 可能原因 | 解决 |
|---|---|---|
| push 报 `does not appear to be a git repository` | 裸仓库没建，或 `deploy` 远端地址写错 | `git remote -v` 核对；按第六节在服务器重建裸仓库 |
| push 报 `Permission denied (publickey)` | 本地 ssh 没配好 | 先单独跑 `ssh root@wellwin.top` 确认能进，再发布 |
| push 成功但线上没变 | 钩子没跑或跑失败 | `git push` 的输出里 `remote:` 行就是钩子日志；再看 `ssh root@wellwin.top 'tail -20 /www/git/staticweb.git/deploy.log'` |
| 线上首页 404 | `index.html` 没上去，或 Nginx 的 `/staticTool/` alias 被改 | 查静态目录里有没有 `index.html`；Nginx 配置见后端 DEPLOY.md 第四节 |
| 页面白屏、控制台 404 `assets/xxx.js` | 产物没推全（本地 dist 被编辑器/Xftp 占用，`clean-dist` 清空失败） | 脚本会中止；关掉占用程序后重跑 `npm run deploy` |
| 图标/地图数据 404 | `dist/favicon.svg` 或 `dist/data/` 没上去 | 本地 `npm run build` 后看 `dist/` 有没有这两项；它们来自 `public/` |
| 手工放进 `assets/` 或 `data/` 的文件不见了 | 那里是构建的地盘，`clean` 会清 | 挪到目录别处；见第五节 |
| 线上多出一个老版本留下的顶层文件 | 它是手工时代上传的、不归构建管，钩子不会碰它 | 手工删掉，或加进钩子的 `MANAGED` 清单 |
| 推送时刷一屏 `LF will be replaced by CRLF` | `.deploy/.git/info/attributes` 丢了（手工删过 `.deploy` 但没重建） | 删掉整个 `.deploy/`，下一次 `npm run deploy` 会重建 |
| 产物明明改过，却被提示「与上一次发布一致」 | 改动没影响产物（改了注释/未引用的文件），或改动没保存 | 确实想重发：`npm run deploy -- --force` |
| 服务器磁盘吃紧 | 裸仓库留着每一版产物的历史（每版几 MB，旧的 chunk 会长期留着） | `ssh root@wellwin.top 'git --git-dir=/www/git/staticweb.git gc --prune=now'` |

---

## 八、常用命令速查

```bash
npm run deploy                                   # 发布
npm run deploy -- --dry-run                       # 预演，不碰线上
npm run deploy -- --force                         # 产物没变也重发一次
npm run health                                    # 线上体检（与本地构建比对入口 chunk）
npm run backup                                    # 备份到 GitHub
ssh root@wellwin.top 'sh /www/git/staticweb.git/hooks/selftest.sh'              # 钩子沙箱演练
ssh root@wellwin.top 'tail -5 /www/git/staticweb.git/deploy.log'                # 线上发布记录
ssh root@wellwin.top 'ls -l /www/wwwroot/wellwin.top_3000/staticTool/index.html'  # 首页时间戳
```

---

## 九、相关文件

| 文件 | 作用 |
|---|---|
| `scripts/deploy.mjs` | 一键发布：构建 → 同步 `.deploy/` → 提交 → 推送 |
| `scripts/health.mjs` | 线上体检：比对线上与本地构建的入口 chunk |
| `scripts/clean-dist.mjs` | 构建前清空 dist（Windows 下 dist 被占用时 Vite 的 emptyOutDir 会静默失败） |
| `scripts/deploy-hooks/post-receive` | 服务器钩子（要 scp 到 `/www/git/staticweb.git/hooks/`，必须是 LF 行尾） |
| `scripts/deploy-hooks/selftest.sh` | 钩子沙箱演练（改钩子后先跑它） |
| `.deploy/` | 产物暂存仓库（本地生成、已 gitignore、可随时删掉重建） |

本文档不含任何密钥，可以提交到仓库。
