#!/bin/sh
# 发布钩子沙箱演练
#
#   sh selftest.sh [钩子文件路径]     # 默认用线上那份 /www/git/staticweb.git/hooks/post-receive
#
# 在服务器上用 /tmp 下的假目录把钩子跑两遍，验证三件事：
#   ① 新一版产物上去了、且与源产物逐字节相同；
#   ② 构建产物地盘（index.html、assets/ 等）里的旧 chunk 被清掉；
#   ③ 目录里「不归构建管」的文件一个都没被碰 —— 这是最容易出事的地方。
# 全程不碰 /www/wwwroot/wellwin.top_3000/staticTool。
# 改过钩子之后，先在服务器上跑这个再发布。
set -e

SB=/tmp/staticweb-selftest
HOOK_SRC=${1:-/www/git/staticweb.git/hooks/post-receive}

if [ ! -f "$HOOK_SRC" ]; then
  echo "找不到钩子文件：$HOOK_SRC"
  exit 1
fi

rm -rf "$SB"
mkdir -p "$SB/bare" "$SB/work" "$SB/src/assets" "$SB/src/data"

# 1. 假裸仓库 + 把钩子里的线上路径改写成沙箱路径
git init --bare -q "$SB/bare"
mkdir -p "$SB/bare/info"
printf '* -text\n' > "$SB/bare/info/attributes"   # 与线上裸仓库一致：检出时不做行尾转换
sed -e "s#/www/git/staticweb.git#$SB/bare#g" \
    -e "s#/www/wwwroot/wellwin.top_3000/staticTool#$SB/work#g" \
    "$HOOK_SRC" > "$SB/bare/hooks/post-receive"
chmod +x "$SB/bare/hooks/post-receive"

# 2. 假源码仓库：第一次推「上一版产物」
cd "$SB/src"
git init -q
git symbolic-ref HEAD refs/heads/main
git config user.email selftest@local
git config user.name selftest
printf 'new index\n' > index.html
printf 'chunk v1\n' > assets/index-hash1.js
printf '{}\n' > data/china-geo.json
printf 'svg\n' > favicon.svg
printf 'poster\n' > default-poster.svg
git add -A
git commit -qm 'build v1'
git push -q "$SB/bare" main

# 3. 假静态目录：模拟手工上传时代留下的残留 + 需要保留的非构建产物
cd "$SB/work"
printf 'stale index\n' > index.html
mkdir -p assets last-version
printf 'stale\n' > assets/chunk-legacy.js
printf 'stale\n' > assets/index-hash0.js
printf 'keep me\n' > reserve_space.pl
printf 'keep me\n' > 404.html
printf 'keep me\n' > last-version/index.html
# 下面这些「不归构建管」的东西，发布后必须原样还在
mkdir -p .well-known
printf 'keep me\n' > .well-known/acme-token
printf 'keep me\n' > manual-file.txt

# 4. 第二次推「这一版产物」，让钩子在「已有旧文件」的目录上跑
printf 'new index v2\n' > "$SB/src/index.html"
printf 'chunk v2\n' > "$SB/src/assets/index-hash2.js"
rm "$SB/src/default-poster.svg"   # 这一版不再产出它：顺带验证「产物清单里有、目录里没有」不会让钩子报错
git -C "$SB/src" add -A
git -C "$SB/src" commit -qm 'build v2'
git -C "$SB/src" push -q "$SB/bare" main

echo "=== 发布后的静态目录 ==="
ls -a "$SB/work"
echo "=== 断言 ==="
test -f "$SB/work/index.html" || { echo "FAIL: index.html 缺失"; exit 1; }
cmp -s "$SB/src/index.html" "$SB/work/index.html" || { echo "FAIL: index.html 与源产物不是逐字节相同"; exit 1; }
cmp -s "$SB/src/assets/index-hash2.js" "$SB/work/assets/index-hash2.js" || { echo "FAIL: 产物内容与源不一致"; exit 1; }
test -f "$SB/work/assets/index-hash2.js" || { echo "FAIL: 新产物没上去"; exit 1; }
test -f "$SB/work/assets/index-hash1.js" || { echo "FAIL: 上一版仍被跟踪的产物被误删"; exit 1; }
test ! -e "$SB/work/assets/index-hash0.js" || { echo "FAIL: 手工时代残留没清掉"; exit 1; }
test ! -e "$SB/work/assets/chunk-legacy.js" || { echo "FAIL: 手工时代残留没清掉"; exit 1; }
test -f "$SB/work/reserve_space.pl" || { echo "FAIL: reserve_space.pl 被误删"; exit 1; }
test -f "$SB/work/404.html" || { echo "FAIL: 404.html 被误删"; exit 1; }
test -f "$SB/work/last-version/index.html" || { echo "FAIL: last-version/ 被误删"; exit 1; }
test -f "$SB/work/.well-known/acme-token" || { echo "FAIL: .well-known/ 被误删（路径限定没生效）"; exit 1; }
test -f "$SB/work/manual-file.txt" || { echo "FAIL: 目录里的手工文件被误删（路径限定没生效）"; exit 1; }
test ! -e "$SB/work/default-poster.svg" || { echo "FAIL: 这一版不再产出的文件还留着"; exit 1; }
test -f "$SB/work/data/china-geo.json" || { echo "FAIL: data/china-geo.json 缺失"; exit 1; }
echo "PASS: 产物发布、旧 chunk 清理、非构建文件不受影响，都符合预期"

rm -rf "$SB"
