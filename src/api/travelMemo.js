/**
 * 出行备忘（清单）API
 * ------------------------------------------------------------
 * 协作要点：常规同步走 ops 增量接口（只提交"改了什么"），服务端读取最新数据后逐条合并。
 * 整块提交在多人同时改同一份清单时会把对方的改动盖掉，所以常规路径不再使用。
 *
 * 重名不会抛异常：服务端返回 { success: false, code: 'DUPLICATE_TITLE', conflict }，
 * 由调用方决定「覆盖 / 去改名 / 取消」。
 */
import { get, post, patch, del } from './request'

/** 个人空间的清单列表（家庭空间的清单按出行聚合，走 travelTrip 接口） */
export function fetchMemoListApi() {
  return get('/travel-memo/list')
}

/** 单条详情（回完整 memo 结构，含 canEdit） */
export function fetchMemoApi(id) {
  return get(`/travel-memo/${encodeURIComponent(id)}`)
}

/**
 * 新建清单
 * @param {{ title?, data?, tripId?, forOwnerId?: string }} payload
 *   tripId 省略 = 个人空间的独立清单
 *   tripId 有值 = 建在某次出行里；forOwnerId 传 'public' 或 'mem_xxx' 可建公共/虚拟成员的清单
 *   槽位已有清单时服务端返回 existed: true 与那一条（懒创建幂等）
 */
export function createMemoApi(payload) {
  return post('/travel-memo', payload)
}

/** 改清单标题 / 目的地 / 出行日期（任何有编辑权的人） */
export function patchMemoApi(id, payload) {
  return patch(`/travel-memo/${encodeURIComponent(id)}`, payload)
}

/**
 * 增量提交物品与分类改动
 * @param {string} id
 * @param {{ rev?: number, ops: Array<object> }} payload
 * ops 类型：
 *   { op:'item.add', item }
 *   { op:'item.update', id, patch }
 *   { op:'item.delete', id }
 *   { op:'item.toggle', id, checked }
 *   { op:'memo.categories', categories }   仅清单归属人
 *   { op:'memo.members', members }         仅清单归属人
 *   { op:'memo.replace', data }            整块覆盖（只给"本机草稿覆盖云端同名"用）
 */
export function sendMemoOpsApi(id, payload) {
  return patch(`/travel-memo/${encodeURIComponent(id)}/ops`, payload)
}

/** 删除清单（仅归属人） */
export function deleteMemoApi(id) {
  return del(`/travel-memo/${encodeURIComponent(id)}`)
}
