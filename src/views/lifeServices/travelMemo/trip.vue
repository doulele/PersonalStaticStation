<template>
  <div class="trip-page">
    <div class="trip-container">
      <!-- ========== 导航 ========== -->
      <div class="nav-bar">
        <span class="nav-back" @click="goBack">
          <el-icon><ArrowLeft /></el-icon>
        </span>
        <span class="nav-title">{{ trip?.name || '出行' }}</span>
        <span class="nav-right">
          <!-- 删除整个出行放在列表卡片上（这里只留编辑）；图标配文字，跟「分类」按钮一个路数 -->
          <span class="nav-pill-btn" title="编辑出行" @click="showEdit = true">
            <el-icon><EditPen /></el-icon>编辑
          </span>
        </span>
      </div>

      <!-- ========== 全家汇总 ========== -->
      <div v-if="detail" class="summary-card">
        <div class="sum-head">
          <div class="sum-main">
            <span class="sum-total">{{ progress.checked }}</span>
            <span class="sum-sep">/</span>
            <span class="sum-all">{{ progress.total }}</span>
            <span class="sum-label">全家已备</span>
          </div>
          <span v-if="trip?.tripDate" class="sum-date">{{ trip.tripDate }}</span>
        </div>
        <div class="sum-members">
          <div v-for="p in progress.byEntry" :key="p.ownerId || 'public'" class="sum-row">
            <span class="sum-name" :class="{ me: p.isMe }">{{ p.isMe ? '我' : p.name }}</span>
            <div class="sum-bar">
              <div
                class="sum-bar-fill"
                :class="{ done: pctOf(p) === 100 && p.total > 0 }"
                :style="{ width: pctOf(p) + '%' }"
              ></div>
            </div>
            <span class="sum-num">{{ p.checked }}/{{ p.total }}</span>
          </div>
        </div>
      </div>

      <!-- 云端加载提示 -->
      <div v-if="loading" class="tip-bar">正在加载…</div>

      <!-- ========== 分区切换 ========== -->
      <div v-if="tabs.length" class="tabs">
        <span
          v-for="tb in tabs"
          :key="tb.key"
          class="tab"
          :class="{ active: activeKey === tb.key, readonly: !tb.entry.canEdit }"
          @click="activeKey = tb.key"
        >
          {{ tb.label }}
          <em v-if="tb.entry.memo">{{ countOf(tb.entry) }}</em>
        </span>
      </div>

      <!-- ========== 当前分区 ========== -->
      <div v-if="active" class="pane">
        <div v-if="!active.entry.canEdit" class="readonly-tip">
          这是{{ whoLabel(active.entry) }}的清单，只能查看
        </div>

        <!-- 还没开始 -->
        <div v-if="!active.entry.memo" class="empty-slot">
          <div class="es-icon">📦</div>
          <div class="es-text">{{ whoLabel(active.entry) }}还没开始收拾</div>
          <div v-if="active.entry.canEdit" class="es-sub">点开始会直接带上默认分类与常用物品</div>
          <span v-if="active.entry.canEdit" class="es-btn" @click="startSlot(active.entry)">开始</span>
        </div>

        <template v-else>
          <!-- 分类 / 重置：单独一行，右对齐 -->
          <div
            v-if="canEditCats(active.entry) || (!isEmptyMemo(active.entry) && active.entry.canEdit)"
            class="pane-tools"
          >
            <span
              v-if="canEditCats(active.entry)"
              class="pane-tool-btn"
              title="新增分类"
              @click="openAddCategory(active.entry)"
            >
              <el-icon><Plus /></el-icon>新增分类
            </span>
            <span
              v-if="!isEmptyMemo(active.entry) && active.entry.canEdit"
              class="pane-tool-btn ghost"
              title="按默认模板重置分类与物品"
              @click="resetToDefault(active.entry)"
            >
              <el-icon><Refresh /></el-icon>重置
            </span>
          </div>

          <!-- 空清单（老出行，或建的时候还没带模板）：给一个补默认清单的入口 -->
          <div v-if="isEmptyMemo(active.entry) && active.entry.canEdit" class="load-default">
            <span class="ld-text">这份清单还是空的</span>
            <span class="ld-btn" @click="loadDefault(active.entry)">
              <el-icon><Plus /></el-icon>载入默认分类与物品
            </span>
          </div>

          <div
            v-for="cat in categoriesOf(active.entry)"
            :key="cat.id"
            class="cat-card"
            :class="{ expanded: isExpanded(cat.id) }"
          >
            <div class="cat-header" @click="toggleCat(cat.id)">
              <span class="cat-arrow" :class="{ open: isExpanded(cat.id) }">
                <el-icon><ArrowRight /></el-icon>
              </span>
              <span class="cat-name">{{ cat.name }}</span>
              <span class="cat-count">{{ catCheckedCount(active.entry, cat.id) }}/{{ catItems(active.entry, cat.id).length }}</span>
              <span v-if="canEditCats(active.entry) && cat.id !== '__none__'" class="cat-actions" @click.stop>
                <span class="cat-act" title="改分类名" @click="renameCategory(active.entry, cat)">
                  <el-icon><Edit /></el-icon>
                </span>
                <span class="cat-act del" title="删除分类" @click="deleteCategory(active.entry, cat)">
                  <el-icon><Delete /></el-icon>
                </span>
              </span>
            </div>

            <div v-show="isExpanded(cat.id)" class="cat-body">
              <!-- 推荐添加 -->
              <div v-if="active.entry.canEdit && presetsOf(active.entry, cat).length" class="quick-add">
                <div class="qa-toggle" @click.stop="togglePresets(cat.id)">
                  <span class="qa-arrow" :class="{ open: presetsOpen.includes(cat.id) }">
                    <el-icon><ArrowRight /></el-icon>
                  </span>
                  推荐添加（{{ presetsOf(active.entry, cat).length }}项）
                </div>
                <div v-show="presetsOpen.includes(cat.id)" class="qa-chips">
                  <span
                    v-for="name in presetsOf(active.entry, cat)"
                    :key="name"
                    class="qa-chip"
                    @click="quickAdd(active.entry, cat.id, name)"
                  >{{ name }}</span>
                </div>
              </div>

              <!-- 物品 -->
              <div v-if="catItems(active.entry, cat.id).length" class="cat-items">
                <div v-for="item in catItems(active.entry, cat.id)" :key="item.id" class="item-wrap">
                  <ItemRow
                    :item="item"
                    @toggle="toggleItem(active.entry, $event)"
                    @edit="openEditItem(active.entry, $event)"
                    @delete="deleteItem(active.entry, $event)"
                    @qtyChange="(id, delta) => changeQty(active.entry, id, delta)"
                  />
                  <span v-if="item.checked && byName(item.checkedBy)" class="ir-by">
                    {{ byName(item.checkedBy) }}
                  </span>
                </div>
              </div>
              <div v-else class="cat-empty">暂无物品</div>

              <!-- 分类内加物品 -->
              <div v-if="active.entry.canEdit" class="cat-add-item">
                <span class="cat-add-btn" @click="openAddItem(active.entry, cat.id)">
                  <el-icon><Plus /></el-icon>添加物品
                </span>
              </div>
            </div>
          </div>
        </template>
      </div>

      <div class="bottom-spacer"></div>
    </div>

    <!-- ========== 编辑出行（与列表卡片共用同一个弹窗组件） ========== -->
    <TripCreateDialog
      :visible="showEdit"
      :families="[]"
      :trip="trip"
      :can-edit-members="!!detail?.canEditTrip"
      @close="showEdit = false"
      @updated="onTripUpdated"
    />

    <!-- ========== 分类 / 物品弹窗 ========== -->
    <AddCategoryDialog
      :visible="showAddCategory"
      @close="showAddCategory = false"
      @save="saveNewCategory"
    />

    <AddItemDialog
      :visible="showItemDialog"
      :item="itemTarget"
      :categories="activeCategories"
      @close="closeItemDialog"
      @save="saveItem"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { ArrowLeft, ArrowRight, EditPen, Edit, Delete, Plus, Refresh } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { fetchTripApi } from '@/api/travelTrip'
import { createMemoApi, sendMemoOpsApi } from '@/api/travelMemo'
import ItemRow from './components/ItemRow.vue'
import AddItemDialog from './components/AddItemDialog.vue'
import AddCategoryDialog from './components/AddCategoryDialog.vue'
import TripCreateDialog from './components/TripCreateDialog.vue'
import {
  CATEGORY_PRESETS,
  BABY_ITEMS,
  createDefaultMemoTemplate,
  createBabyMemoTemplate
} from './memoDefaults'

const route = useRoute()
const router = useRouter()
const store = useStore()

const detail = ref(null)
const loading = ref(false)
const showEdit = ref(false)
const activeKey = ref('me')

// 分类手风琴：默认全部收起，进来先看分类与进度，想收拾哪类再展开
const expandedCats = ref([])
const presetsOpen = ref([])

const showAddCategory = ref(false)
const showItemDialog = ref(false)
const itemTarget = ref(null)
let dialogEntry = null

const tripId = computed(() => String(route.params.id || ''))
const trip = computed(() => detail.value?.trip || null)
const entries = computed(() => detail.value?.entries || [])
const progress = computed(() => detail.value?.progress || { total: 0, checked: 0, byEntry: [] })
const myUserId = computed(() => store.getters['auth/currentUser']?.userId || '')

const myEntry = computed(() => entries.value.find(e => e.isMe) || null)

/** 分区顺序：我先看自己的，再看别人的，公共放最后 */
const tabs = computed(() => {
  const list = []
  if (myEntry.value) list.push({ key: 'me', label: '我', entry: myEntry.value })
  entries.value.forEach((e) => {
    if (e.isMe) return
    list.push({ key: keyOf(e), label: e.name, entry: e })
  })
  return list
})

const active = computed(() => tabs.value.find(t => t.key === activeKey.value) || tabs.value[0] || null)

/** 添加物品弹窗要按当前分区列分类 */
const activeCategories = computed(() => (active.value?.entry.memo?.categories || []))

const nameMap = computed(() => {
  const map = {}
  entries.value.forEach((e) => {
    if (e.kind === 'account' || e.kind === 'virtual') map[e.ownerId] = e.name
  })
  return map
})

function keyOf(entry) {
  return entry.kind + ':' + (entry.ownerId || 'public')
}

function byName(id) {
  return id ? (nameMap.value[id] || '') : ''
}

/** 分区标签写的是「我」，正文里就别突然冒真名 —— 否则看着像跳到了别人的分区 */
function whoLabel(entry) {
  if (!entry) return '成员'
  return entry.isMe ? '你' : (entry.name || '成员')
}

function pctOf(p) {
  return p.total > 0 ? Math.round((p.checked / p.total) * 100) : 0
}

function countOf(entry) {
  const items = entry.memo?.items || []
  return `${items.filter(i => i.checked).length}/${items.length}`
}

/** 分类结构比物品更严：只有归属人（自己的清单）或共享清单（公共 / 虚拟成员）能改 */
function canEditCats(entry) {
  return !!entry?.canEdit && entry.memo?.canEditCategories !== false
}

function categoriesOf(entry) {
  const cats = entry.memo?.categories || []
  if (cats.length) return cats
  // 没分类：有物品就都归到「全部物品」下；连物品都没有（空清单）就什么都不摆，
  // 那个场景交给上面的「载入默认分类与物品」
  return (entry.memo?.items || []).length ? [{ id: '__none__', name: '全部物品' }] : []
}

/** 一份什么内容都没有的清单 */
function isEmptyMemo(entry) {
  const m = entry.memo
  if (!m) return false
  return (m.categories || []).length === 0 && (m.items || []).length === 0
}

/**
 * 这个虚拟成员是不是"宝宝"
 * 标记存在出行的成员名单上（新建时勾了「宝宝清单」）—— 不能靠名字或分类猜，
 * 否则给"外婆"补默认清单会塞进奶粉和尿不湿。
 */
function isBabySlot(entry) {
  if (entry.kind !== 'virtual') return false
  const vm = (trip.value?.virtualMembers || []).find(v => v.id === entry.ownerId)
  return !!vm?.useBabyTemplate
}

function catItems(entry, catId) {
  const items = entry.memo?.items || []
  const catIds = (entry.memo?.categories || []).map(c => c.id)
  if (!catIds.length) return items
  if (catId === '__none__') return items.filter(it => !catIds.includes(it.categoryId))
  return items.filter(it => it.categoryId === catId)
}

function catCheckedCount(entry, catId) {
  return catItems(entry, catId).filter(it => it.checked).length
}

/** 推荐标签：成人的看分类名，宝宝的分类名对不上就按分类 id 取（BABY_ITEMS 的键就是 bc_*） */
function presetsOf(entry, cat) {
  const presets = CATEGORY_PRESETS[cat.name] || BABY_ITEMS[cat.id] || []
  if (!presets.length) return []
  const existing = new Set(catItems(entry, cat.id).map(it => it.name))
  return presets.filter(n => !existing.has(n))
}

function isExpanded(catId) {
  return expandedCats.value.includes(catId)
}

function toggleCat(catId) {
  expandedCats.value = isExpanded(catId)
    ? expandedCats.value.filter(id => id !== catId)
    : [...expandedCats.value, catId]
}

function togglePresets(catId) {
  presetsOpen.value = presetsOpen.value.includes(catId)
    ? presetsOpen.value.filter(id => id !== catId)
    : [...presetsOpen.value, catId]
}

// ==================== 数据 ====================
async function refresh(silent = false) {
  if (!silent) loading.value = true
  try {
    const res = await fetchTripApi(tripId.value)
    if (res.success && res.data) {
      detail.value = res.data
      // 分区对不上（例如换了出行）时回到第一个
      if (!tabs.value.some(t => t.key === activeKey.value)) {
        activeKey.value = tabs.value[0]?.key || 'me'
      }
    } else if (!silent) {
      ElMessage.error(res.error || '读取出行失败')
      router.replace('/lifeServices/travelMemo')
    }
  } catch {
    if (!silent) ElMessage.error('网络异常，请稍后再试')
  } finally {
    loading.value = false
  }
}

/** 切分区时收起所有分类：分类 id（c1~c9）在不同人的清单里是复用的，不重置会误展开 */
watch(activeKey, () => {
  expandedCats.value = []
  presetsOpen.value = []
})

/**
 * 成员没有清单时按需创建（懒创建），并带上默认分类与常用物品
 * —— 空清单进去只能看到一片空白，等于逼用户从零敲。
 */
async function ensureMemo(entry) {
  if (entry.memo) return entry.memo
  if (!entry.canEdit) return null

  const payload = {
    tripId: tripId.value,
    /*
     * 标题必须显式带上"这是谁的清单"。
     * 出行创建者的清单标题就是出行名（后端建出行时这么写的），如果这里也不给标题、
     * 让后端按出行名兜底，就会和创建者那份撞名 —— 同一个出行内不允许重名，
     * 于是别人的「开始」永远点不动，报"已存在同名备忘"。
     */
    title: `${trip.value?.name || '出行'} · ${entry.name || '我'}`,
    // 虚拟成员（宝宝）在新建出行时已经带了模板；走到这里说明是后加的成员，给成人默认清单
    data: createDefaultMemoTemplate(entry.kind === 'public' ? 'public' : 'personal')
  }
  if (entry.kind === 'public') payload.forOwnerId = 'public'
  else if (entry.kind === 'virtual') payload.forOwnerId = entry.ownerId

  try {
    const res = await createSlot(payload)
    if (res.success && res.data) {
      entry.memo = res.data
      return entry.memo
    }
    ElMessage.error(res.error || '无法创建清单')
  } catch {
    ElMessage.error('创建清单失败，请检查网络')
  }
  return null
}

/** 撞名（比如家人昵称和虚拟成员同名）时加个序号再建一次，别让「开始」点不动 */
async function createSlot(payload) {
  const res = await createMemoApi(payload)
  if (!res.success && res.code === 'DUPLICATE_TITLE') {
    return createMemoApi({ ...payload, title: `${payload.title}（2）` })
  }
  return res
}

async function startSlot(entry) {
  const memo = await ensureMemo(entry)
  if (!memo) return
  // 刚建出来的清单顺手展开第一类，不然点了"开始"还是满屏收起状态
  const first = (memo.categories || [])[0]?.id
  if (first) expandedCats.value = [first]
}

/**
 * 给一份空清单补上默认分类与物品
 * 两个来源：本次改动之前建的出行（后端那时候还不认识模板），以及以后万一清空了
 */
async function loadDefault(entry) {
  const memo = entry.memo
  if (!memo) return
  const tpl = isBabySlot(entry)
    ? createBabyMemoTemplate()
    : createDefaultMemoTemplate(entry.kind === 'public' ? 'public' : 'personal')
  const categories = JSON.parse(JSON.stringify(tpl.categories))
  const items = JSON.parse(JSON.stringify(tpl.items))

  memo.categories = categories
  memo.items = items
  const first = categories[0]?.id
  if (first) expandedCats.value = [first]

  const ops = [{ op: 'memo.categories', categories }, ...items.map(item => ({ op: 'item.add', item }))]
  const ok = await commit(entry, ops)
  if (ok) ElMessage.success('已载入默认清单')
}

/**
 * 按默认模板重置：把这份清单的分类与物品换成最新的默认清单
 * 不是"载入"而是"重置"—— 现有分类、物品、数量、勾选状态都会被替换掉，所以要走二次确认。
 * 用在"出行是几天前建的，默认清单后来改过了"这种场景。
 */
async function resetToDefault(entry) {
  const memo = entry.memo
  if (!memo) return
  const empty = isEmptyMemo(entry)

  if (!empty) {
    try {
      await ElMessageBox.confirm(
        `会用默认清单替换「${entry.name}」现在的分类与物品，已有的物品、数量、勾选都会丢掉。`,
        '按默认模板重置',
        { confirmButtonText: '重置', cancelButtonText: '取消', type: 'warning' }
      )
    } catch {
      return
    }
  }

  const tpl = isBabySlot(entry)
    ? createBabyMemoTemplate()
    : createDefaultMemoTemplate(entry.kind === 'public' ? 'public' : 'personal')
  const categories = JSON.parse(JSON.stringify(tpl.categories))
  const items = JSON.parse(JSON.stringify(tpl.items))

  // 走差分 ops：删掉现有物品 → 换分类结构 → 加默认物品（跟详情页"加载模板"一个路数）
  const ops = [
    ...(memo.items || []).map(it => ({ op: 'item.delete', id: it.id })),
    { op: 'memo.categories', categories },
    ...items.map(item => ({ op: 'item.add', item }))
  ]

  memo.categories = categories
  memo.items = items
  const first = categories[0]?.id
  expandedCats.value = first ? [first] : []

  const ok = await commit(entry, ops)
  if (ok) ElMessage.success(`已换成默认清单（${categories.length} 类 / ${items.length} 项）`)
}

async function sendOps(memo, ops) {
  try {
    const res = await sendMemoOpsApi(memo.id, { rev: memo.rev, ops })
    if (res.success && res.data?.memo) {
      // 以服务端合并后的结果为准：别人同时改过的东西会一并带回来
      Object.assign(memo, res.data.memo)
      const skipped = res.data.skipped || []
      if (skipped.some(s => s.reason === 'FORBIDDEN')) {
        ElMessage.warning('部分改动没有权限，已跳过')
      }
      return true
    }
    ElMessage.error(res.error || '同步失败')
    return false
  } catch {
    ElMessage.warning('同步失败，改动稍后重试')
    return false
  }
}

/** 改动没上去时回读服务端，别让界面留着一条线上并不存在的物品 */
async function commit(entry, ops) {
  const memo = entry.memo
  if (!memo) return false
  const ok = await sendOps(memo, ops)
  if (!ok) await refresh(true)
  return ok
}

function newItemId() {
  return 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)
}

// ==================== 物品操作 ====================
async function toggleItem(entry, itemId) {
  if (!entry.canEdit) {
    ElMessage.info(`这是${whoLabel(entry)}的清单，只能查看`)
    return
  }
  const memo = await ensureMemo(entry)
  if (!memo) return

  const target = memo.items.find(i => i.id === itemId)
  if (!target) return

  target.checked = !target.checked
  target.checkedBy = target.checked ? myUserId.value : ''
  await commit(entry, [{ op: 'item.toggle', id: target.id, checked: target.checked }])
}

async function changeQty(entry, itemId, delta) {
  if (!entry.canEdit) return
  const memo = entry.memo
  if (!memo) return
  const item = memo.items.find(i => i.id === itemId)
  if (!item) return
  item.quantity = Math.max(1, Math.min(99, (item.quantity || 1) + delta))
  await commit(entry, [{ op: 'item.update', id: item.id, patch: { quantity: item.quantity } }])
}

function buildItem(name, categoryId, extra = {}) {
  return {
    id: newItemId(),
    name,
    categoryId,
    quantity: 1,
    checked: false,
    icon: '',
    note: '',
    assigneeId: null,
    sortOrder: 0,
    ...extra
  }
}

async function quickAdd(entry, catId, name) {
  const memo = await ensureMemo(entry)
  if (!memo) return
  const item = buildItem(name, catId)
  memo.items.push(item)
  await commit(entry, [{ op: 'item.add', item }])
}

function openAddItem(entry, catId) {
  dialogEntry = entry
  itemTarget.value = { categoryId: catId }
  showItemDialog.value = true
}

function openEditItem(entry, item) {
  dialogEntry = entry
  itemTarget.value = item
  showItemDialog.value = true
}

function closeItemDialog() {
  showItemDialog.value = false
  itemTarget.value = null
  dialogEntry = null
}

async function saveItem(formData) {
  const entry = dialogEntry
  if (!entry) return closeItemDialog()
  const memo = await ensureMemo(entry)
  if (!memo) return closeItemDialog()

  if (itemTarget.value?.id) {
    const idx = memo.items.findIndex(i => i.id === itemTarget.value.id)
    if (idx === -1) return closeItemDialog()
    const patch = { ...formData }
    memo.items[idx] = { ...memo.items[idx], ...patch }
    closeItemDialog()
    await commit(entry, [{ op: 'item.update', id: memo.items[idx].id, patch }])
    return
  }

  const item = buildItem(formData.name, formData.categoryId, {
    quantity: formData.quantity || 1,
    note: formData.note || ''
  })
  memo.items.push(item)
  // 加完就展开这一分类，让人看见东西进去了
  if (!isExpanded(item.categoryId)) expandedCats.value = [...expandedCats.value, item.categoryId]
  closeItemDialog()
  await commit(entry, [{ op: 'item.add', item }])
}

async function deleteItem(entry, itemId) {
  if (!entry.canEdit) return
  const memo = entry.memo
  if (!memo) return
  const idx = memo.items.findIndex(i => i.id === itemId)
  if (idx === -1) return
  const [removed] = memo.items.splice(idx, 1)
  const ok = await commit(entry, [{ op: 'item.delete', id: removed.id }])
  if (ok) ElMessage.success('已删除')
}

// ==================== 分类操作 ====================
function openAddCategory(entry) {
  dialogEntry = entry
  showAddCategory.value = true
}

function syncCategories(entry, categories) {
  entry.memo.categories = categories
  return commit(entry, [{ op: 'memo.categories', categories: JSON.parse(JSON.stringify(categories)) }])
}

async function saveNewCategory(formData) {
  const entry = dialogEntry
  showAddCategory.value = false
  if (!entry?.memo) return
  const cats = entry.memo.categories || []
  const newCat = {
    id: 'cat_' + Date.now(),
    name: formData.name,
    icon: '',
    note: formData.note || '',
    sortOrder: cats.length,
    // 分区里的清单是"某一个人的"，新分类归个人；公共清单里则归公共
    scope: entry.kind === 'public' ? 'public' : 'personal'
  }
  entry.memo.categories = [...cats, newCat]
  expandedCats.value = [...expandedCats.value, newCat.id]
  await syncCategories(entry, entry.memo.categories)
}

async function renameCategory(entry, cat) {
  try {
    const { value } = await ElMessageBox.prompt('改个名字', '分类名称', {
      inputValue: cat.name,
      inputPattern: /\S/,
      inputErrorMessage: '名字不能为空',
      confirmButtonText: '保存',
      cancelButtonText: '取消'
    })
    const name = String(value || '').trim()
    if (!name || name === cat.name) return
    cat.name = name
    await syncCategories(entry, entry.memo.categories)
  } catch { /* 取消 */ }
}

async function deleteCategory(entry, cat) {
  const cats = entry.memo?.categories || []
  if (cats.length <= 1) {
    ElMessage.warning('至少保留一个分类')
    return
  }
  try {
    await ElMessageBox.confirm(
      `删除「${cat.name}」？它下面的物品会移到第一个分类。`,
      '删除分类',
      { confirmButtonText: '删除', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }

  const rest = cats.filter(c => c.id !== cat.id)
  const fallbackId = rest[0]?.id || ''
  const moved = (entry.memo.items || []).filter(it => it.categoryId === cat.id)
  moved.forEach((it) => { it.categoryId = fallbackId })
  entry.memo.categories = rest
  expandedCats.value = expandedCats.value.filter(id => id !== cat.id)

  const ops = moved.map(it => ({ op: 'item.update', id: it.id, patch: { categoryId: fallbackId } }))
  ops.push({ op: 'memo.categories', categories: JSON.parse(JSON.stringify(rest)) })
  await commit(entry, ops)
}

// ==================== 编辑出行 ====================
function onTripUpdated() {
  showEdit.value = false
  refresh()
  ElMessage.success('已保存')
}

// ==================== 轮询：让"互相可见"真的有用 ====================
let pollTimer = null

function stopPoll() {
  if (pollTimer) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

function startPoll() {
  stopPoll()
  // 只在页面可见时拉，切到后台就停，别白耗流量
  pollTimer = setInterval(() => {
    if (document.visibilityState === 'visible') refresh(true)
  }, 30000)
}

onMounted(async () => {
  await refresh()
  startPoll()
})

onUnmounted(stopPoll)

// 同一页面内切换出行时重新取数
watch(() => route.params.id, () => {
  activeKey.value = 'me'
  expandedCats.value = []
  refresh()
})

function goBack() {
  router.push('/lifeServices/travelMemo')
}
</script>

<style lang="scss" scoped>
$brand: #6366f1;
$text-primary: #0f172a;
$text-secondary: #64748b;
$text-muted: #94a3b8;

.trip-page {
  min-height: 100vh;
  background: #f5f7fa;
  display: flex;
  justify-content: center;
}

.trip-container {
  width: 100%;
  max-width: 520px;
  min-height: 100vh;
  background: #fff;
  position: relative;
  box-shadow: 0 0 60px rgba(0, 0, 0, 0.05);
}

// ===================== 导航 =====================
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

  &:hover { background: #f1f5f9; }
}

.nav-title {
  flex: 1;
  margin-left: 6px;
  font-size: 17px;
  font-weight: 700;
  color: $text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.nav-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.nav-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  border-radius: 14px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: $brand;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;

  .el-icon { font-size: 13px; }

  &:hover { opacity: 0.88; }
}

// ===================== 汇总卡 =====================
.summary-card {
  margin: 12px 14px 0;
  padding: 14px;
  border-radius: 16px;
  background: linear-gradient(135deg, rgba(99, 102, 241, 0.08) 0%, rgba(139, 92, 246, 0.08) 100%);
  border: 1px solid rgba(99, 102, 241, 0.16);
}

.sum-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 10px;
}

.sum-main {
  display: flex;
  align-items: baseline;
  gap: 2px;
}

.sum-total {
  font-size: 22px;
  font-weight: 800;
  color: $brand;
  line-height: 1;
}

.sum-sep, .sum-all {
  font-size: 14px;
  color: $text-muted;
}

.sum-label {
  margin-left: 6px;
  font-size: 13px;
  color: $text-secondary;
}

.sum-date {
  font-size: 12px;
  color: $text-secondary;
}

.sum-members {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sum-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sum-name {
  width: 48px;
  flex: none;
  font-size: 12px;
  color: $text-secondary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;

  &.me {
    color: $brand;
    font-weight: 700;
  }
}

.sum-bar {
  flex: 1;
  height: 6px;
  border-radius: 3px;
  background: rgba(148, 163, 184, 0.25);
  overflow: hidden;
}

.sum-bar-fill {
  height: 100%;
  border-radius: 3px;
  background: $brand;
  transition: width 0.25s;

  &.done { background: #10b981; }
}

.sum-num {
  width: 44px;
  flex: none;
  text-align: right;
  font-size: 12px;
  color: $text-muted;
}

.tip-bar {
  margin: 12px 14px 0;
  padding: 8px 14px;
  border-radius: 10px;
  font-size: 12px;
  color: $text-secondary;
  background: #f5f6fa;
  text-align: center;
}

// ===================== 分区 =====================
.tabs {
  display: flex;
  gap: 6px;
  padding: 12px 14px 0;
  overflow-x: auto;

  &::-webkit-scrollbar { display: none; }
}

// 分类 / 重置：单独一行，右对齐
.pane-tools {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-bottom: 10px;
}

.pane-tool-btn {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 6px 12px;
  border-radius: 14px;
  font-size: 12px;
  font-weight: 600;
  color: $brand;
  background: rgba(99, 102, 241, 0.08);
  border: 1px dashed rgba(99, 102, 241, 0.35);
  cursor: pointer;
  user-select: none;
  white-space: nowrap;

  &:hover { background: rgba(99, 102, 241, 0.16); }

  // 重置是次级操作，别跟"新增分类"抢注意力
  &.ghost {
    color: $text-secondary;
    background: #f8fafc;
    border-color: #cbd5e1;

    &:hover {
      color: $brand;
      border-color: $brand;
      background: rgba(99, 102, 241, 0.06);
    }
  }
}

.tab {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 14px;
  font-size: 13px;
  font-weight: 600;
  color: $text-secondary;
  background: #f1f5f9;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: all 0.2s;

  em {
    font-style: normal;
    font-size: 11px;
    color: $text-muted;
  }

  &.active {
    color: #fff;
    background: $brand;

    em { color: rgba(255, 255, 255, 0.85); }
  }

  &.readonly:not(.active) {
    // 只读分区给个淡淡的标记，点进去之前就知道改不了
    background: #f8fafc;
    color: $text-muted;
  }
}

.pane {
  padding: 12px 14px 0;
}

.readonly-tip {
  margin-bottom: 10px;
  padding: 8px 12px;
  border-radius: 10px;
  font-size: 12px;
  color: #92400e;
  background: #fffbeb;
  border: 1px solid #fde68a;
}

.empty-slot {
  padding: 40px 20px;
  text-align: center;
  border-radius: 16px;
  background: #f8fafc;
  border: 1px dashed #e2e8f0;

  .es-icon { font-size: 32px; }
  .es-text {
    margin-top: 8px;
    font-size: 13px;
    color: $text-secondary;
  }
  .es-sub {
    margin-top: 6px;
    font-size: 12px;
    color: $text-muted;
  }
  .es-btn {
    display: inline-block;
    margin-top: 14px;
    padding: 7px 20px;
    border-radius: 18px;
    font-size: 13px;
    font-weight: 600;
    color: #fff;
    background: $brand;
    cursor: pointer;
  }
}

// ===================== 空清单 → 载入默认 =====================
.load-default {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  margin-bottom: 10px;
  border-radius: 14px;
  background: #f8fafc;
  border: 1px dashed #e2e8f0;
}

.ld-text {
  font-size: 13px;
  color: $text-secondary;
}

.ld-btn {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 6px 12px;
  border-radius: 14px;
  font-size: 12px;
  font-weight: 600;
  color: #fff;
  background: $brand;
  cursor: pointer;
  white-space: nowrap;

  &:hover { opacity: 0.9; }
}

// ===================== 分类手风琴 =====================
.cat-card {
  margin-bottom: 10px;
  border-radius: 14px;
  background: #fff;
  border: 1px solid rgba(226, 232, 240, 0.9);
  overflow: hidden;
  transition: all 0.2s;

  &.expanded {
    border-color: rgba(99, 102, 241, 0.3);
    box-shadow: 0 2px 12px rgba(99, 102, 241, 0.08);
  }
}

.cat-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 11px 12px;
  cursor: pointer;
  user-select: none;

  &:hover { background: #f8fafc; }
}

.cat-arrow {
  display: flex;
  align-items: center;
  flex: none;
  font-size: 13px;
  color: $text-muted;
  transition: transform 0.2s;

  &.open {
    transform: rotate(90deg);
    color: $brand;
  }
}

.cat-name {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 700;
  color: $text-primary;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cat-count {
  flex: none;
  padding: 1px 8px;
  border-radius: 9px;
  font-size: 11px;
  font-weight: 600;
  color: $brand;
  background: rgba(99, 102, 241, 0.1);
}

.cat-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex: none;
}

.cat-act {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  font-size: 13px;
  color: $text-muted;
  cursor: pointer;

  &:hover { background: #f1f5f9; color: $brand; }
  &.del:hover { background: #fef2f2; color: #ef4444; }
}

.cat-body {
  padding: 0 0 10px;
  border-top: 1px solid #f1f5f9;
}

// ===================== 推荐添加 =====================
.quick-add {
  padding: 8px 12px 0;
}

.qa-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: $text-muted;
  cursor: pointer;
  user-select: none;

  &:hover { color: $brand; }
}

.qa-arrow {
  display: flex;
  align-items: center;
  font-size: 11px;
  transition: transform 0.2s;

  &.open { transform: rotate(90deg); color: $brand; }
}

.qa-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}

.qa-chip {
  padding: 4px 10px;
  border-radius: 12px;
  font-size: 12px;
  color: $brand;
  background: rgba(99, 102, 241, 0.08);
  border: 1px solid rgba(99, 102, 241, 0.2);
  cursor: pointer;
  user-select: none;

  &:hover { background: $brand; color: #fff; }
}

// ===================== 物品 =====================
.item-wrap {
  display: flex;
  align-items: center;
  padding-right: 10px;

  :deep(.item-row) {
    flex: 1;
    min-width: 0;
  }
}

// ItemRow 的行间分隔线靠 `.item-row + .item-row`，这里为了挂"谁勾的"多包了一层，补回来
.item-wrap + .item-wrap :deep(.item-row) {
  border-top: 1px solid #f1f5f9;
}

.ir-by {
  flex: none;
  font-size: 11px;
  color: $brand;
  background: rgba(99, 102, 241, 0.1);
  padding: 1px 6px;
  border-radius: 6px;
}

.cat-empty {
  padding: 12px 14px;
  font-size: 12px;
  color: $text-muted;
}

.cat-add-item {
  padding: 6px 12px 0;
}

.cat-add-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  color: $text-secondary;
  border: 1px dashed #cbd5e1;
  cursor: pointer;

  &:hover { color: $brand; border-color: $brand; background: rgba(99, 102, 241, 0.06); }
}

.bottom-spacer {
  height: 40px;
}

// ===================== 移动端 =====================
@media (max-width: 520px) {
  .trip-container { box-shadow: none; }
  .summary-card { margin: 10px 12px 0; padding: 12px; }
  .pane { padding: 10px 12px 0; }
  .tabs { padding: 10px 12px 0; }
  .sum-name { width: 44px; }
  .sum-num { width: 40px; }
  .cat-header { padding: 10px; }
  .item-wrap { padding-right: 8px; }
  .nav-title { font-size: 16px; }
}
</style>

<style lang="scss" src="./trip-global.scss"></style>
