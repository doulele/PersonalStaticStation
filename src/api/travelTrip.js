/**
 * 出行（家庭空间的清单容器）API
 * ------------------------------------------------------------
 * 一次出行聚合"这次旅行里全家各自的清单"，所以列表接口会带回全员进度摘要。
 * 没有家庭的用户不会用到这些接口。
 */
import { get, post, patch, del } from './request'

/** 我参与的出行列表（含 progress.byEntry 全员进度） */
export function fetchTripListApi() {
  return get('/travel-trip/list')
}

/**
 * 出行详情：按人展开的清单槽位
 * @returns entries: [{ ownerId, name, kind: 'account'|'virtual'|'public', memo, canEdit }]
 */
export function fetchTripApi(id) {
  return get(`/travel-trip/${encodeURIComponent(id)}`)
}

/**
 * 新建出行
 * @param {{ name, destination?, tripDate?, familyId?, virtualMembers?: Array<{name, emoji?, template?}> }} payload
 */
export function createTripApi(payload) {
  return post('/travel-trip', payload)
}

/** 改出行名 / 目的地 / 日期（任何家庭成员都能改） */
export function updateTripApi(id, payload) {
  return patch(`/travel-trip/${encodeURIComponent(id)}`, payload)
}

/**
 * 改这次出行的成员与参与范围（仅创建者）
 * 新增的成员会被建出清单，删除的连清单一起清；参与范围与公共清单开关一起提交。
 * @param {string} id
 * @param {Array|{ virtualMembers?: Array, memberScope?: 'all'|'me', withPublic?: boolean, publicTemplate?: object }} payload
 */
export function updateTripMembersApi(id, payload) {
  const body = Array.isArray(payload) ? { virtualMembers: payload } : (payload || {})
  return patch(`/travel-trip/${encodeURIComponent(id)}/members`, body)
}

/** 删除整个出行（仅创建者），连带其下所有清单 */
export function deleteTripApi(id) {
  return del(`/travel-trip/${encodeURIComponent(id)}`)
}
