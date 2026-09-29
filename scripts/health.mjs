/**
 * 线上体检 —— 确认线上跑的就是本地刚构建的那一版
 *
 *   npm run health
 *
 * 只看「首页能打开」不够：那样只能说明静态服务活着，说明不了跑的是不是刚发布的产物。
 * 这里用「本地产物里的入口 chunk 文件名」和「线上首页引用的入口 chunk 文件名」对比：
 * Vite 的 chunk 名带内容哈希，两边一致 = 线上文件与本地构建逐字节相同。
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const BASE = process.env.SITE_BASE || 'https://wellwin.top/staticTool'

function pickEntry(html) {
  return html.match(/\/staticTool\/assets\/(index-[A-Za-z0-9_-]+\.js)/)?.[1] || null
}

function localEntry() {
  const p = join(ROOT, 'dist', 'index.html')
  if (!existsSync(p)) return null
  return pickEntry(readFileSync(p, 'utf8'))
}

async function main() {
  let liveHtml
  let res
  try {
    res = await fetch(`${BASE}/index.html?t=${Date.now()}`, {
      headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' }
    })
    liveHtml = await res.text()
  } catch (e) {
    console.error(`线上首页取不到：${e.message}`)
    process.exit(1)
  }
  if (!res.ok) {
    console.error(`线上首页返回 HTTP ${res.status}`)
    process.exit(1)
  }

  const live = pickEntry(liveHtml)
  const local = localEntry()

  console.log(`线上首页      : HTTP ${res.status} · ${liveHtml.length} 字节`)
  console.log(`线上入口 chunk: ${live || '（未解析到）'}`)
  console.log(`本地产物入口  : ${local || '（本地无 dist，跳过比对；先跑一次 npm run build）'}`)

  if (live) {
    const assetRes = await fetch(`${BASE}/assets/${live}`, { method: 'HEAD' })
    const size = assetRes.headers.get('content-length')
    console.log(`入口文件      : HTTP ${assetRes.status}${size ? ` · ${Number(size).toLocaleString()} 字节` : ''}`)
    if (!assetRes.ok) process.exit(1)
  }

  if (local && live && local !== live) {
    console.log('结论：线上与本地构建【不一致】—— 发布大概率没生效，或本地构建在发布之后又改过')
    process.exit(1)
  }
  console.log(local && live ? '结论：线上与本地构建一致' : '结论：线上首页正常（未做产物比对）')
}

main()
