/**
 * 出行备忘 · 本机存储层
 * ------------------------------------------------------------
 * 两个 key：
 *   travel_memo             —— 「本机当前备忘」，沿用旧版本的单份结构（不换 key，
 *                              避免老用户的数据凭空消失）。未登录时它就是全部数据；
 *                              登录后它是一份「草稿」，入云成功后打上 cloudId 标记。
 *   travel_memo_cloud_cache —— 已登录用户的云端列表缓存，只为断网/接口失败时兜底，
 *                              不是权威源；登出必须清掉（否则换账号会看到上一个人的备忘）。
 *
 * 判定「未入云的草稿」= 有内容 且 没有 cloudId。列表页据此决定是否显示提示条。
 */

export const LOCAL_MEMO_KEY = 'travel_memo'
export const CLOUD_CACHE_KEY = 'travel_memo_cloud_cache'
export const DETAIL_CACHE_KEY = 'travel_memo_detail_cache'

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw)
    return parsed == null ? fallback : parsed
  } catch {
    return fallback
  }
}

function writeJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

// ==================== 本机当前备忘 ====================

/** 读取本机当前备忘；没有则返回 null */
export function readLocalMemo() {
  const data = readJSON(LOCAL_MEMO_KEY, null)
  return data && typeof data === 'object' && !Array.isArray(data) ? data : null
}

/** 写入本机当前备忘（整体覆盖） */
export function writeLocalMemo(memo) {
  if (!memo || typeof memo !== 'object') return false
  return writeJSON(LOCAL_MEMO_KEY, memo)
}

/** 清空本机当前备忘 */
export function clearLocalMemo() {
  try { localStorage.removeItem(LOCAL_MEMO_KEY) } catch { /* ignore */ }
}

/** 这份备忘有没有值得入云的内容 */
export function hasLocalMemoContent(memo) {
  if (!memo || typeof memo !== 'object') return false
  const hasTitle = String(memo.title || '').trim().length > 0
  const hasItems = Array.isArray(memo.items) && memo.items.length > 0
  return hasTitle || hasItems
}

/** 是不是「有内容但还没上云」的草稿 */
export function isUnsyncedDraft(memo) {
  if (!memo || typeof memo !== 'object') return false
  if (memo.cloudId) return false
  return hasLocalMemoContent(memo)
}

/**
 * 入云成功后打标记。
 * 标记之后这份本机备忘不再被当作"待提交草稿"，但内容仍留着，
 * 详情页访问 /detail/local 时会被重定向到云端 id。
 */
export function markLocalMemoSynced(cloudId) {
  const memo = readLocalMemo()
  if (!memo || !cloudId) return false
  memo.cloudId = cloudId
  memo.syncedAt = new Date().toISOString()
  return writeLocalMemo(memo)
}

// ==================== 云端列表缓存 ====================

/** 缓存云端列表（含写入时间，便于判断是否过期） */
export function writeCloudCache(list) {
  return writeJSON(CLOUD_CACHE_KEY, {
    list: Array.isArray(list) ? list : [],
    cachedAt: new Date().toISOString()
  })
}

/** 读取云端列表缓存，返回 { list, cachedAt } 或 null */
export function readCloudCache() {
  const data = readJSON(CLOUD_CACHE_KEY, null)
  if (!data || !Array.isArray(data.list)) return null
  return { list: data.list, cachedAt: data.cachedAt || '' }
}

/** 清空云端列表缓存（登出、切换账号时必须调用） */
export function clearCloudCache() {
  try { localStorage.removeItem(CLOUD_CACHE_KEY) } catch { /* ignore */ }
}

// ==================== 云端单条的本地副本 ====================
/*
 * 单独用一个 key（map[id] = memo），不能借用 LOCAL_MEMO_KEY ——
 * 那个 key 表示"本机那一份"，写进云端副本会让列表页把它误判成未入云的草稿，
 * 于是同一份备忘在列表里出现两次（「本机」角标 + 云端卡）。
 */

/** 记下一条云端备忘的副本（按 id 存），接口失败时至少能打开 */
export function writeDetailCache(memo) {
  if (!memo || !memo.id) return false
  const map = readJSON(DETAIL_CACHE_KEY, {}) || {}
  map[String(memo.id)] = memo
  return writeJSON(DETAIL_CACHE_KEY, map)
}

/** 读某条云端备忘的本地副本 */
export function readDetailCache(id) {
  if (!id) return null
  const map = readJSON(DETAIL_CACHE_KEY, {}) || {}
  const item = map[String(id)]
  return item && typeof item === 'object' ? item : null
}

/** 删掉某条副本（备忘被删除时调用） */
export function clearDetailCache(id) {
  if (!id) return
  const map = readJSON(DETAIL_CACHE_KEY, {}) || {}
  if (!(String(id) in map)) return
  delete map[String(id)]
  writeJSON(DETAIL_CACHE_KEY, map)
}

/** 清掉全部副本 */
export function clearAllDetailCache() {
  try { localStorage.removeItem(DETAIL_CACHE_KEY) } catch { /* ignore */ }
}

/** 登出时的统一清理 */
export function clearMemoCloudData() {
  clearCloudCache()
  clearAllDetailCache()
}
