<template>
  <div class="memo-list-page">
    <div class="memo-list-container">
      <!-- ========== 顶部导航 ========== -->
      <div class="nav-bar">
        <span class="nav-back" @click="goBack">
          <el-icon><ArrowLeft /></el-icon>
        </span>
        <span class="nav-title">出行备忘</span>
        <span class="nav-right">
          <span class="nav-new-btn" @click="onPrimaryCreate">
            <el-icon><Plus /></el-icon>{{ primaryCreateLabel }}
          </span>
        </span>
      </div>

      <!-- ========== 未登录：说明历史列表为什么是空的 ========== -->
      <div v-if="!isLoggedIn" class="tip-card tip-login">
        <div class="tip-text">
          <div class="tip-title">登录后可保存多份备忘</div>
          <div class="tip-desc">现在这份只存在本机，换设备或清缓存就没了</div>
        </div>
        <span class="tip-btn" @click="goLogin">去登录</span>
      </div>

      <!-- ========== 已登录 + 本机有未入云的草稿 ========== -->
      <div v-else-if="unsyncedDraft" class="tip-card tip-sync">
        <div class="tip-text">
          <div class="tip-title">有 1 份本机备忘还没保存到云端</div>
          <div class="tip-desc">保存后换设备也能看到</div>
        </div>
        <span class="tip-btn" @click="saveDraftToCloud">
          <el-icon><Upload /></el-icon>{{ savingDraft ? '保存中' : '保存' }}
        </span>
      </div>

      <!-- 云端加载中 / 连不上时的兜底提示 -->
      <div v-if="loading" class="cache-notice">正在加载云端数据…</div>
      <div v-else-if="cacheNotice" class="cache-notice">{{ cacheNotice }}</div>

      <!-- ========== 出行（家庭空间） ========== -->
      <template v-if="isLoggedIn && families.length > 0">
        <div class="block-head">
          <span class="block-title">出行</span>
          <span class="block-sub">一家人各自的清单，放一起看进度</span>
        </div>

        <div v-if="trips.length > 0" class="trip-cards">
          <div
            v-for="trip in trips"
            :key="trip.id"
            class="trip-card"
            @click="openTrip(trip)"
          >
            <div class="tc-head">
              <span class="tc-name">{{ trip.name }}</span>
              <span v-if="trip.tripDate" class="tc-date">{{ trip.tripDate }}</span>
              <!-- 详情/编辑/删除都收在卡片的这个入口里（删除只有创建者能点） -->
              <el-dropdown
                trigger="click"
                class="tc-more"
                @click.stop
                @command="cmd => onTripCommand(cmd, trip)"
              >
                <span class="tc-more-btn" title="更多操作" @click.stop>
                  <el-icon><MoreFilled /></el-icon>
                </span>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="detail">
                      <el-icon><View /></el-icon>详情
                    </el-dropdown-item>
                    <el-dropdown-item command="edit">
                      <el-icon><EditPen /></el-icon>编辑
                    </el-dropdown-item>
                    <el-dropdown-item v-if="canDeleteTrip(trip)" command="delete">
                      <el-icon><Delete /></el-icon>删除
                    </el-dropdown-item>
                    <el-dropdown-item command="copy">
                      <el-icon><CopyDocument /></el-icon>创建相同出行
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
            <div class="tc-progress">
              <div
                v-for="p in (trip.progress?.byEntry || [])"
                :key="p.ownerId || 'public'"
                class="tc-p"
              >
                <span class="tc-p-name" :class="{ me: p.isMe }">{{ p.isMe ? '我' : p.name }}</span>
                <span class="tc-p-num" :class="{ done: p.total > 0 && p.checked === p.total }">
                  {{ p.checked }}/{{ p.total }}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="block-empty">
          还没有出行。点右上角「新建出行」，把这次旅行的清单建起来。
        </div>
      </template>

      <!-- ========== 我的清单 ========== -->
      <!--
        有家庭时不再作为并列主入口：出行已经覆盖"自己的清单"（新建出行时选「只有我」就行）。
        但已有的独立清单不能藏起来，所以收成一行折叠的次入口，且只在确实有清单时出现。
      -->
      <template v-if="isLoggedIn && (!hasFamily || cards.length > 0)">
        <div class="block-head" :class="{ foldable: hasFamily }" @click="togglePersonal">
          <span class="block-title">{{ hasFamily ? '独立清单' : '我的清单' }}</span>
          <span v-if="hasFamily" class="block-sub">{{ cards.length }} 份 · 不归某次出行</span>
          <span v-if="!hasFamily" class="block-add" @click.stop="createMemo">
            <el-icon><Plus /></el-icon>新建
          </span>
          <span v-else class="block-fold-arrow" :class="{ open: personalOpen }">
            <el-icon><ArrowRight /></el-icon>
          </span>
        </div>
      </template>

      <div v-if="cards.length > 0 && (!hasFamily || personalOpen)" class="memo-cards">
        <div
          v-for="card in cards"
          :key="card.key"
          class="memo-card"
          @click="openMemo(card)"
        >
          <div class="mc-main">
            <div class="mc-head">
              <span class="mc-title">{{ card.title }}</span>
              <span v-if="card.isLocal" class="mc-badge">本机</span>
            </div>
            <div class="mc-meta">
              <span v-if="card.destination" class="mc-meta-item">📍 {{ card.destination }}</span>
              <span v-if="card.tripDate" class="mc-meta-item">📅 {{ card.tripDate }}</span>
              <span v-if="card.updatedAt" class="mc-meta-item">🕒 {{ formatDate(card.updatedAt) }}</span>
            </div>
          </div>
          <div class="mc-right">
            <div class="mc-progress">
              <span class="mc-progress-num">{{ card.checkedCount }}/{{ card.itemCount }}</span>
              <span class="mc-progress-label">已带</span>
            </div>
            <span
              v-if="!card.isLocal"
              class="mc-del"
              title="删除"
              @click.stop="removeMemo(card)"
            >
              <el-icon><Delete /></el-icon>
            </span>
          </div>
        </div>
      </div>

      <!-- ========== 空状态 ========== -->
      <div v-else-if="!hasTrips" class="empty-guide">
        <div class="empty-icon">🎒</div>
        <div class="empty-title">{{ isLoggedIn ? '还没有保存的清单' : '还没有备忘' }}</div>
        <div class="empty-desc">
          {{ isLoggedIn ? '新建一份清单，或建一次出行和全家人一起收拾' : '先做一份本机清单，登录后可以存多份' }}
        </div>
        <div class="empty-actions">
          <span class="empty-action-btn" @click="onPrimaryCreate">
            <el-icon><Plus /></el-icon>{{ primaryCreateLabel }}
          </span>
        </div>
      </div>

      <div class="bottom-spacer"></div>
    </div>

    <!-- 本机备忘入云时撞上同名 → 覆盖 / 去改名 / 取消 -->
    <DuplicateTitleDialog
      :visible="showDuplicateDialog"
      :conflict="duplicateConflict"
      @cancel="handleDuplicateCancel"
      @rename="handleRename"
      @overwrite="handleOverwrite"
    />

    <!-- 新建 / 编辑出行（同一个弹窗，编辑由卡片上的操作唤起） -->
    <TripCreateDialog
      :visible="showTripDialog || !!editTrip || showCopyDialog"
      :families="families"
      :trip="editTrip"
      :prefill="copyPrefill"
      :can-edit-members="editTrip ? !!editTrip.canEditTrip : true"
      @close="closeTripDialog"
      @created="onTripCreated"
      @updated="onTripUpdated"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { ArrowLeft, ArrowRight, Plus, Delete, Upload, MoreFilled, View, EditPen, CopyDocument } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import DuplicateTitleDialog from './components/DuplicateTitleDialog.vue'
import TripCreateDialog from './components/TripCreateDialog.vue'
import { createEmptyMemo } from './memoDefaults'
import {
  readLocalMemo,
  hasLocalMemoContent,
  isUnsyncedDraft,
  markLocalMemoSynced,
  readCloudCache,
  writeCloudCache,
  clearDetailCache
} from '@/utils/travelMemoLocal'
import {
  fetchMemoListApi,
  createMemoApi,
  sendMemoOpsApi,
  deleteMemoApi
} from '@/api/travelMemo'
import { fetchMyFamilies } from '@/api/familyMeeting'
import { fetchTripListApi, fetchTripApi, deleteTripApi } from '@/api/travelTrip'

const router = useRouter()
const store = useStore()

const isLoggedIn = computed(() => !!store.getters['auth/isLoggedIn'])
const myUserId = computed(() => store.getters['auth/currentUser']?.userId || '')

/**
 * 能不能删这次出行
 * 后端新版会直接给 canEditTrip；老后端没这个字段时用 ownerId 兜底，
 * 免得"前端更新了、后端还没重启"时删除入口直接消失
 */
function canDeleteTrip(trip) {
  if (typeof trip?.canEditTrip === 'boolean') return trip.canEditTrip
  return !!myUserId.value && trip?.ownerId === myUserId.value
}

// ===================== 数据 =====================
const draftMemo = ref(null)      // 本机那份（未登录时的全部数据 / 登录后未入云的草稿）
const cloudList = ref([])        // 个人空间的清单
const families = ref([])         // 我参与的家庭
const trips = ref([])            // 出行列表（带全员进度摘要）
const loading = ref(false)
const creating = ref(false)
const savingDraft = ref(false)
const cacheNotice = ref('')
const showDuplicateDialog = ref(false)
const duplicateConflict = ref(null)
const showTripDialog = ref(false)
const editTrip = ref(null)
const showCopyDialog = ref(false)
const copyPrefill = ref(null)

const unsyncedDraft = computed(() => isUnsyncedDraft(draftMemo.value))
const hasFamily = computed(() => families.value.length > 0)
const hasTrips = computed(() => isLoggedIn.value && hasFamily.value && trips.value.length > 0)

/** 有家庭时「独立清单」默认收起（它是次入口，不是主路径） */
const personalOpen = ref(false)

function togglePersonal() {
  if (hasFamily.value) personalOpen.value = !personalOpen.value
}

/** 有家庭时主路径是"新建出行"，没有家庭才退回建个人清单 */
const primaryCreateLabel = computed(() => {
  if (!isLoggedIn.value) return '开始创建'
  return families.value.length > 0 ? '新建出行' : '新建清单'
})

const localCard = computed(() => {
  const m = draftMemo.value
  if (!m || m.cloudId) return null
  if (isLoggedIn.value && !isUnsyncedDraft(m)) return null
  return buildCard({
    key: 'local',
    isLocal: true,
    id: 'local',
    title: String(m.title || '').trim() || '当前备忘',
    destination: m.destination || '',
    tripDate: m.tripDate || '',
    items: m.items || [],
    updatedAt: m.updatedAt || m.createdAt || ''
  })
})

const cards = computed(() => {
  const list = []
  if (localCard.value) list.push(localCard.value)
  if (isLoggedIn.value) {
    cloudList.value.forEach(m => list.push(buildCard({ ...m, key: m.id, isLocal: false })))
  }
  return list
})

function buildCard(raw) {
  const items = Array.isArray(raw.items) ? raw.items : []
  return {
    key: raw.key,
    isLocal: !!raw.isLocal,
    id: raw.id,
    title: raw.title || '未命名行程',
    destination: raw.destination || '',
    tripDate: raw.tripDate || '',
    itemCount: raw.itemCount ?? items.length,
    checkedCount: raw.checkedCount ?? items.filter(it => it && it.checked).length,
    updatedAt: raw.updatedAt || raw.createdAt || ''
  }
}

// ===================== 加载 =====================
onMounted(refresh)

async function refresh() {
  draftMemo.value = readLocalMemo()

  if (!isLoggedIn.value) {
    cloudList.value = []
    families.value = []
    trips.value = []
    return
  }

  loading.value = true
  cacheNotice.value = ''
  try {
    await Promise.all([loadMemos(), loadFamilies()])
    if (families.value.length > 0) await loadTrips()
    else trips.value = []
  } finally {
    loading.value = false
  }
}

async function loadMemos() {
  try {
    const res = await fetchMemoListApi()
    if (res.success && res.data) {
      cloudList.value = res.data.list || []
      writeCloudCache(cloudList.value)
    } else {
      fallbackToCache(res.error || '读取云端列表失败')
    }
  } catch {
    fallbackToCache('云端暂时连不上')
  }
}

async function loadFamilies() {
  try {
    const res = await fetchMyFamilies()
    families.value = res.success && Array.isArray(res.data) ? res.data : []
  } catch {
    families.value = []
  }
}

async function loadTrips() {
  try {
    const res = await fetchTripListApi()
    if (res.success && res.data) trips.value = res.data.list || []
  } catch {
    trips.value = []
  }
}

function fallbackToCache(message) {
  const cache = readCloudCache()
  cloudList.value = cache?.list || []
  cacheNotice.value = cloudList.value.length
    ? `${message}，下面是上次同步的列表`
    : `${message}，稍后再试`
}

// ===================== 打开 / 新建 =====================
function openTrip(trip) {
  router.push(`/lifeServices/travelMemo/trip/${trip.id}`)
}

function openMemo(card) {
  router.push(`/lifeServices/travelMemo/detail/${card.id}`)
}

/** 导航栏主按钮：家庭走"新建出行"，否则建个人清单 */
function onPrimaryCreate() {
  if (!isLoggedIn.value) {
    router.push('/lifeServices/travelMemo/detail/local')
    return
  }
  if (families.value.length > 0) {
    showTripDialog.value = true
    return
  }
  createMemo()
}

function onTripCreated(trip) {
  showTripDialog.value = false
  if (trip?.id) router.push(`/lifeServices/travelMemo/trip/${trip.id}`)
}

function closeTripDialog() {
  showTripDialog.value = false
  editTrip.value = null
  showCopyDialog.value = false
  copyPrefill.value = null
}

/** 卡片右上角的下拉：详情 / 编辑 / 创建相同出行 / 删除 */
function onTripCommand(cmd, trip) {
  if (cmd === 'detail') openTrip(trip)
  else if (cmd === 'edit') editTrip.value = trip
  else if (cmd === 'copy') copyTrip(trip)
  else if (cmd === 'delete') removeTrip(trip)
}

/**
 * 创建相同出行：把这次出行的分类与物品抄一份到新出行里
 * 抄的是"结构"，不是状态 —— 所有物品一律归零成未带，否则新出行一建出来就是"已备齐"
 */
async function copyTrip(trip) {
  try {
    const res = await fetchTripApi(trip.id)
    if (!res.success || !res.data) {
      ElMessage.error(res.error || '读取出行失败')
      return
    }
    const entries = res.data.entries || []
    const mine = entries.find(e => e.isMe && e.memo)
    const pub = entries.find(e => e.kind === 'public' && e.memo)

    const virtualTemplates = {}
    entries.filter(e => e.kind === 'virtual' && e.memo).forEach((e) => {
      virtualTemplates[e.ownerId] = stripChecked(e.memo)
    })

    copyPrefill.value = {
      name: `${trip.name || '出行'} 副本`,
      destination: trip.destination || '',
      // 日期不继承：复制是为了下一次出门，留着旧日期只会误导
      tripDate: '',
      familyId: trip.familyId || '',
      memberScope: trip.memberScope,
      withPublic: trip.withPublic,
      virtualMembers: trip.virtualMembers || [],
      virtualTemplates,
      myTemplate: mine ? stripChecked(mine.memo) : null,
      publicTemplate: pub ? stripChecked(pub.memo) : null
    }
    showCopyDialog.value = true
  } catch {
    ElMessage.error('读取出行失败，请检查网络')
  }
}

/** 分类 + 物品照抄，选中状态与"谁勾的"清空 */
function stripChecked(memo) {
  return {
    categories: JSON.parse(JSON.stringify(memo.categories || [])),
    items: JSON.parse(JSON.stringify(memo.items || [])).map(it => ({
      ...it,
      checked: false,
      checkedBy: '',
      checkedAt: ''
    }))
  }
}

function onTripUpdated() {
  closeTripDialog()
  loadTrips()
  ElMessage.success('已保存')
}

function removeTrip(trip) {
  ElMessageBox.confirm(
    `将删除「${trip.name}」以及全家人在这份出行里的所有清单，不可恢复。`,
    '删除出行',
    { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
  ).then(async () => {
    try {
      const res = await deleteTripApi(trip.id)
      if (!res.success) {
        ElMessage.error(res.error || '删除失败')
        return
      }
      trips.value = trips.value.filter(t => t.id !== trip.id)
      ElMessage.success('已删除')
    } catch {
      ElMessage.error('删除失败，请检查网络')
    }
  }).catch(() => {})
}

async function createMemo() {
  if (!isLoggedIn.value) {
    router.push('/lifeServices/travelMemo/detail/local')
    return
  }
  if (creating.value) return
  creating.value = true
  try {
    const title = nextAvailableTitle()
    const data = { ...createEmptyMemo(), title }
    const res = await createMemoApi({ title, data })
    if (res.success && res.data) {
      router.push(`/lifeServices/travelMemo/detail/${res.data.id}`)
      return
    }
    ElMessage.error(res.error || '新建失败')
  } catch {
    ElMessage.error('新建失败，请检查网络')
  } finally {
    creating.value = false
  }
}

/** 默认名不打断用户：重名就自动加序号 */
function nextAvailableTitle() {
  const base = '未命名清单'
  const taken = new Set(cloudList.value.map(m => String(m.title || '').trim().toLowerCase()))
  const draftTitle = String(draftMemo.value?.title || '').trim().toLowerCase()
  if (draftTitle) taken.add(draftTitle)

  if (!taken.has(base.toLowerCase())) return base
  let n = 2
  while (taken.has((base + n).toLowerCase())) n++
  return base + n
}

// ===================== 本机草稿 → 云端 =====================
async function saveDraftToCloud() {
  if (savingDraft.value) return
  const m = draftMemo.value
  if (!m || !hasLocalMemoContent(m)) {
    ElMessage.info('这份备忘还没有内容')
    return
  }

  savingDraft.value = true
  try {
    const res = await createMemoApi({ title: m.title || '未命名清单', data: { ...m } })
    if (res.success && res.data) {
      markLocalMemoSynced(res.data.id)
      draftMemo.value = readLocalMemo()
      await refresh()
      ElMessage.success('已保存到云端')
      return
    }
    if (res.code === 'DUPLICATE_TITLE') {
      duplicateConflict.value = res.conflict || null
      showDuplicateDialog.value = true
      return
    }
    ElMessage.error(res.error || '保存到云端失败')
  } catch {
    ElMessage.error('保存到云端失败，请检查网络')
  } finally {
    savingDraft.value = false
  }
}

async function handleOverwrite() {
  const target = duplicateConflict.value
  const m = draftMemo.value
  showDuplicateDialog.value = false
  if (!target?.id || !m) return

  savingDraft.value = true
  try {
    // 覆盖是用户明确点过的一次性动作，不是并发编辑路径，所以走整块替换 op
    const res = await sendMemoOpsApi(target.id, {
      ops: [{
        op: 'memo.replace',
        data: { items: m.items || [], categories: m.categories || [], members: m.members || [] }
      }]
    })
    if (res.success && res.data?.memo) {
      markLocalMemoSynced(target.id)
      draftMemo.value = readLocalMemo()
      await refresh()
      ElMessage.success(`已覆盖云端清单「${res.data.memo.title}」`)
    } else if (res.code === 'FORBIDDEN') {
      ElMessage.error('没有权限覆盖这份清单')
    } else {
      ElMessage.error(res.error || '覆盖失败')
    }
  } catch {
    ElMessage.error('覆盖失败，请检查网络')
  } finally {
    savingDraft.value = false
  }
}

/** 去改名：改名要动标题，交给详情页去做 */
function handleRename() {
  showDuplicateDialog.value = false
  router.push({ path: '/lifeServices/travelMemo/detail/local', query: { edit: 'title' } })
}

function handleDuplicateCancel() {
  showDuplicateDialog.value = false
  duplicateConflict.value = null
}

// ===================== 删除 =====================
function removeMemo(card) {
  if (card.isLocal) return
  ElMessageBox.confirm(`删除后不可恢复，确定删除「${card.title}」吗？`, '删除清单', {
    confirmButtonText: '删除',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(async () => {
    try {
      const res = await deleteMemoApi(card.id)
      if (!res.success) {
        ElMessage.error(res.error || '删除失败')
        return
      }
      cloudList.value = cloudList.value.filter(m => m.id !== card.id)
      writeCloudCache(cloudList.value)
      clearDetailCache(card.id)
      ElMessage.success('已删除')
    } catch {
      ElMessage.error('删除失败，请检查网络')
    }
  }).catch(() => {})
}

// ===================== 其它 =====================
function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const md = `${d.getMonth() + 1}月${d.getDate()}日`
  return d.getFullYear() === new Date().getFullYear() ? md : `${d.getFullYear()}年${md}`
}

function goLogin() {
  router.push({ path: '/login', query: { redirect: '/lifeServices/travelMemo' } })
}

function goBack() {
  router.push('/lifeServices')
}
</script>

<style lang="scss" scoped>
$brand: #6366f1;
$text-primary: #0f172a;
$text-secondary: #64748b;
$text-muted: #94a3b8;

.memo-list-page {
  min-height: 100vh;
  background: #f5f7fa;
  display: flex;
  justify-content: center;
}

.memo-list-container {
  width: 100%;
  max-width: 520px;
  min-height: 100vh;
  background: #fff;
  position: relative;
  box-shadow: 0 0 60px rgba(0, 0, 0, 0.05);
}

// ===================== 导航栏 =====================
.nav-bar {
  position: sticky;
  top: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  height: 52px;
  padding: 0 14px;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(226, 232, 240, 0.8);
}

.nav-back {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  color: $text-secondary;
  cursor: pointer;
  font-size: 16px;
  transition: all 0.2s;

  &:hover { background: #f1f5f9; }
}

.nav-title {
  flex: 1;
  margin-left: 6px;
  font-size: 17px;
  font-weight: 700;
  color: $text-primary;
  letter-spacing: -0.01em;
}

.nav-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.nav-new-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 16px;
  font-size: 13px;
  font-weight: 600;
  color: #fff;
  background: $brand;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: all 0.2s;

  .el-icon { font-size: 14px; }

  &:hover { opacity: 0.88; }
}

// ===================== 提示卡片 =====================
.tip-card {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 12px 14px 0;
  padding: 12px 14px;
  border-radius: 14px;

  .tip-text { flex: 1; min-width: 0; }

  .tip-title {
    font-size: 14px;
    font-weight: 600;
    color: $text-primary;
    line-height: 1.4;
  }

  .tip-desc {
    margin-top: 2px;
    font-size: 12px;
    color: $text-secondary;
    line-height: 1.4;
  }

  .tip-btn {
    flex-shrink: 0;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 14px;
    border-radius: 16px;
    font-size: 13px;
    font-weight: 600;
    color: #fff;
    background: $brand;
    cursor: pointer;
    user-select: none;
    transition: all 0.2s;

    &:hover { opacity: 0.88; }
  }
}

.tip-login {
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(139, 92, 246, 0.08) 100%);
  border: 1px solid rgba(99, 102, 241, 0.16);
}

.tip-sync {
  background: #fffbeb;
  border: 1px solid #fde68a;
}

.cache-notice {
  margin: 12px 14px 0;
  padding: 8px 14px;
  border-radius: 10px;
  font-size: 12px;
  color: $text-secondary;
  background: #f5f6fa;
}

// ===================== 区块标题 =====================
.block-head {
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 18px 14px 0;
}

.block-title {
  font-size: 15px;
  font-weight: 700;
  color: $text-primary;
}

.block-sub {
  font-size: 12px;
  color: $text-muted;
}

.block-add {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 12px;
  font-weight: 600;
  color: $brand;
  cursor: pointer;
  user-select: none;
}

// 独立清单：有家庭时是一行可折叠的次入口
.block-head.foldable {
  cursor: pointer;
  user-select: none;
}

.block-fold-arrow {
  margin-left: auto;
  display: flex;
  align-items: center;
  font-size: 13px;
  color: $text-muted;
  transition: transform 0.2s;

  &.open {
    transform: rotate(90deg);
    color: $brand;
  }
}

.block-empty {
  margin: 10px 14px 0;
  padding: 16px;
  border-radius: 14px;
  font-size: 13px;
  color: $text-secondary;
  background: #f8fafc;
  border: 1px dashed #e2e8f0;
}

// ===================== 出行卡片 =====================
.trip-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px 0;
}

.trip-card {
  padding: 14px;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.06) 0%, rgba(139, 92, 246, 0.06) 100%);
  border: 1px solid rgba(99, 102, 241, 0.18);
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: rgba(99, 102, 241, 0.4);
    box-shadow: 0 4px 16px rgba(99, 102, 241, 0.12);
    transform: translateY(-1px);
  }
}

.tc-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.tc-name {
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 700;
  color: $text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tc-more {
  flex: none;
}

.tc-more-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  font-size: 15px;
  color: $text-muted;
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    color: $brand;
    background: rgba(99, 102, 241, 0.1);
  }
}

.tc-date {
  flex: none;
  font-size: 12px;
  color: $text-secondary;
}

.tc-progress {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 8px;
}

.tc-p {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.tc-p-name {
  font-size: 12px;
  color: $text-secondary;

  &.me {
    color: $brand;
    font-weight: 700;
  }
}

.tc-p-num {
  font-size: 12px;
  font-weight: 600;
  color: $text-muted;

  &.done { color: #10b981; }
}

// ===================== 清单列表 =====================
.memo-cards {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
}

.memo-card {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 14px;
  border-radius: 16px;
  background: #fff;
  border: 1px solid rgba(226, 232, 240, 0.9);
  box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
  cursor: pointer;
  transition: all 0.2s;

  &:hover {
    border-color: rgba(99, 102, 241, 0.35);
    box-shadow: 0 4px 16px rgba(99, 102, 241, 0.1);
    transform: translateY(-1px);
  }
}

.mc-main {
  flex: 1;
  min-width: 0;
}

.mc-head {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mc-title {
  font-size: 15px;
  font-weight: 600;
  color: $text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mc-badge {
  flex-shrink: 0;
  padding: 1px 6px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 600;
  color: #b45309;
  background: #fef3c7;
}

.mc-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 5px;
}

.mc-meta-item {
  font-size: 12px;
  color: $text-muted;
}

.mc-right {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.mc-progress {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  line-height: 1.2;

  .mc-progress-num {
    font-size: 14px;
    font-weight: 700;
    color: $brand;
  }

  .mc-progress-label {
    font-size: 11px;
    color: $text-muted;
  }
}

.mc-del {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  color: $text-muted;
  font-size: 15px;
  transition: all 0.2s;

  &:hover {
    color: #ef4444;
    background: #fef2f2;
  }
}

// ===================== 空状态 =====================
.empty-guide {
  padding: 56px 24px 64px;
  text-align: center;

  .empty-icon { font-size: 44px; }

  .empty-title {
    margin-top: 12px;
    font-size: 16px;
    font-weight: 700;
    color: $text-primary;
  }

  .empty-desc {
    margin-top: 6px;
    font-size: 13px;
    color: $text-secondary;
    line-height: 1.5;
  }

  .empty-actions {
    margin-top: 20px;
    display: flex;
    justify-content: center;
  }

  .empty-action-btn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 9px 20px;
    border-radius: 20px;
    font-size: 14px;
    font-weight: 600;
    color: #fff;
    background: linear-gradient(135deg, $brand 0%, #8b5cf6 100%);
    cursor: pointer;
    user-select: none;
    transition: all 0.2s;

    &:hover { opacity: 0.9; }
  }
}

.bottom-spacer {
  height: 40px;
}

// ===================== 移动端 =====================
@media (max-width: 520px) {
  .memo-list-container { box-shadow: none; }

  .nav-title { font-size: 16px; }

  .tip-card {
    margin: 10px 12px 0;
    padding: 10px 12px;
    gap: 10px;

    .tip-btn { padding: 6px 12px; }
  }

  .cache-notice { margin: 10px 12px 0; }

  .block-head { padding: 16px 12px 0; }

  .trip-cards {
    padding: 10px 12px 0;
    gap: 8px;
  }

  .trip-card { padding: 12px; }

  .memo-cards {
    padding: 10px 12px;
    gap: 8px;
  }

  .memo-card { padding: 12px; gap: 10px; }

  .mc-right { gap: 6px; }

  .empty-guide { padding: 40px 20px 48px; }
}
</style>

<style lang="scss" src="./list-global.scss"></style>
