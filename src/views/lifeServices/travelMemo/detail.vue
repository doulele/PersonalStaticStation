<template>
  <div class="memo-page">
    <div class="memo-container">
      <!-- ========== 顶部导航栏 ========== -->
      <div class="nav-bar">
      <span class="nav-back" @click="goBack">
        <el-icon><ArrowLeft /></el-icon>
      </span>
      <span class="nav-title">{{ memo.title || '出行备忘' }}</span>
      <span class="nav-right">
        <span v-if="canSaveToCloud" class="nav-cloud-btn" @click="saveToCloud">
          <el-icon><Upload /></el-icon>{{ saving ? '保存中' : '保存到云端' }}
        </span>
        <span v-if="canEdit" class="nav-members">
          <el-icon><User /></el-icon>{{ memo.members?.length || 0 }}
        </span>
        <span v-if="canEdit" class="nav-edit-btn" @click="showMemoEdit = true">
          <el-icon><EditPen /></el-icon>
        </span>
      </span>
      </div>

      <!-- 云端加载提示 -->
      <div v-if="loading" class="memo-loading">正在加载云端备忘…</div>

      <!-- 家人清单：只读提示（服务端同样会拦，这里只是别让人白点） -->
      <div v-if="!canEdit" class="memo-readonly">这是家人的清单，只能查看</div>

      <!-- ========== 进度摘要卡片 ========== -->
      <div class="progress-card" :class="{ collapsed: progressCollapsed }">
        <div class="progress-toggle" @click="progressCollapsed = !progressCollapsed">
          <span class="toggle-icon" :class="{ open: !progressCollapsed }">
            <el-icon><ArrowRight /></el-icon>
          </span>
          <span class="toggle-label">进度概览</span>
          <span class="toggle-badge">{{ displayCheckedCount }}/{{ displayTotalCount }}</span>
        </div>
        <div class="progress-card-body" v-show="!progressCollapsed">
        <!-- 整体进度 -->
        <div class="total-progress">
          <div class="total-progress-header">
            <span class="total-label">整体进度</span>
            <span class="total-count-num">
              <strong>{{ displayCheckedCount }}</strong>
              <span class="total-sep">/</span>
              {{ displayTotalCount }}
              <span class="total-pct">· {{ displayPercent }}%</span>
            </span>
          </div>
          <div class="progress-bar-wrap total-bar-wrap">
            <div
              class="progress-bar-fill"
              :class="pctClass(displayPercent)"
              :style="{ width: displayPercent + '%' }"
            ></div>

          </div>
        </div>

        <!-- 分割线 -->
        <div class="progress-divider"></div>

        <!-- 公共/个人进度 -->
        <div class="member-progress-list">
          <div v-for="m in displayMembers" :key="m.id" class="member-progress-row">
            <!-- <span class="mp-avatar" :class="memberAvatarClass(m)"></span> -->
            <span class="mp-name" :class="{ 'mp-name-public': m.id === 'public' }">
              {{ m.name }}
            </span>
            <span class="mp-count">{{ m.checked }}/{{ m.total }}</span>
            <div class="mp-bar-wrap">
              <div
                class="mp-bar-fill"
                :class="pctClass(m.percent)"
                :style="{ width: m.percent + '%' }"
              ></div>

            </div>
            <span class="mp-pct" :class="pctTextClass(m.percent)">
              {{ m.percent }}%
              <span v-if="m.percent === 100" class="mp-check">完成</span>
            </span>
          </div>
        </div>
        </div>
      </div>

      <!-- ========== 搜索框 ========== -->
      <div class="search-wrap">
        <el-icon class="search-icon"><Search /></el-icon>
        <input
          v-model="searchQuery"
          class="search-input"
          placeholder="搜索物品或备注..."
          clearable
        />
        <span v-if="searchQuery" class="search-clear" @click="searchQuery = ''">
          <el-icon><Close /></el-icon>
        </span>
      </div>

      <!-- ========== 筛选标签栏 ========== -->
      <div class="filter-card">
        <div class="filter-row member-row">
          <div class="filter-tabs">
            <span
              class="filter-tab member"
              :class="{ active: activeMemberFilter === 'public' }"
              @click="activeMemberFilter = 'public'"
            >
              公共
            </span>
              <span
                v-for="m in (memo.members || [])"
                :key="m.id"
                class="filter-tab member"
                :class="{ active: activeMemberFilter === m.id, 'filter-tab-baby': m.type === 'baby' }"
                @click="activeMemberFilter = m.id"
              >
                {{ m.name }}
              </span>
              <span class="filter-tab add-member-tab" @click="showMemberManage = true" title="添加成员">
                <el-icon><Plus /></el-icon>
              </span>
          </div>
        </div>
        <div class="filter-row status-row">
          <div class="filter-tabs">
            <span
              v-for="tab in statusFilterTabs"
              :key="tab.key"
              class="filter-tab status"
              :class="{ active: activeStatusFilter === tab.key }"
              @click="activeStatusFilter = tab.key"
            >{{ tab.label }}</span>
          </div>
        </div>
      </div>

      <!-- ========== 新增分类按钮 ========== -->
      <div v-if="canEdit" class="add-category-wrap">
      <span class="add-category-btn" @click="addNewCategory">
        <el-icon><Plus /></el-icon>新增分类
      </span>
      </div>

      <!-- ========== 分类手风琴面板 ========== -->
      <div class="category-list" v-if="filteredCategories.length > 0">
        <div
          v-for="cat in filteredCategories"
          :key="cat.id"
          class="cat-card"
          :class="{ expanded: activeCategories.includes(cat.id) }"
        >
          <!-- 分类标题行 -->
          <div class="cat-header" @click="toggleCategory(cat.id)">
            <span class="cat-arrow" :class="{ open: activeCategories.includes(cat.id) }">
              <el-icon><ArrowRight /></el-icon>
            </span>
            <div class="cat-title" @click.stop>
              <input v-if="editingCatId === cat.id"
                v-model="editCatName"
                class="cat-name-input-inline"
                @keyup.enter="saveCatName(cat)"
                @blur="saveCatName(cat)"
              />
              <span v-else class="cat-name">{{ cat.name }}</span>
            </div>
            <span class="cat-count-badge">{{ getCatChecked(cat.id) }}/{{ getCatTotal(cat.id) }}</span>
            <span v-if="canEdit" class="cat-actions" @click.stop>
              <span class="cat-action-btn" @click="startEditCat(cat)" title="编辑名称">
                <el-icon><Edit /></el-icon>
              </span>
              <span class="cat-action-btn cat-action-del" @click="deleteCategory(cat)" title="删除分类">
                <el-icon><Delete /></el-icon>
              </span>
            </span>
          </div>
          <div class="cat-body">
            <!-- 快捷添加标签 -->
            <div v-if="canEdit && getPresetsForCat(cat).length > 0" class="quick-add-row">
              <div class="qa-toggle" @click.stop="togglePresets(cat.id)">
                <span class="qa-toggle-arrow" :class="{ open: activePresets.includes(cat.id) }">
                  <el-icon><ArrowRight /></el-icon>
                </span>
                推荐添加（{{ getPresetsForCat(cat).length }}项）
              </div>
              <div v-show="activePresets.includes(cat.id)" class="qa-chips">
                <span
                  v-for="name in getPresetsForCat(cat)"
                  :key="name"
                  class="qa-chip"
                  @click="openQuickAdd(cat.id, name)"
                >{{ name }}</span>
              </div>
            </div>

            <!-- 物品列表 -->
            <div class="cat-items" v-if="getCatItems(cat.id).length > 0">
              <ItemRow
                v-for="item in getCatItems(cat.id)"
                :key="item.id"
                :item="item"
                @toggle="toggleItem"
                @edit="openEditItem"
                @delete="deleteItem"
                @qtyChange="handleQtyChange"
              />
            </div>

            <!-- 空状态 -->
            <div v-if="getCatItems(cat.id).length === 0" class="cat-empty">
              <span>暂无物品，点击上方标签快速添加</span>
            </div>

            <!-- 添加物品按钮 -->
            <div v-if="canEdit" class="cat-add-item-wrap">
              <span class="cat-add-item-btn" @click="openAddItemForCat(cat.id)">
                <el-icon><Plus /></el-icon>添加物品
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 无分类空状态 -->
      <div v-if="filteredCategories.length === 0" class="no-results">
        <div v-if="(memo.items?.length || 0) === 0" class="empty-guide">
          <div class="empty-icon">🎒</div>
          <div class="empty-title">准备出发吧！</div>
          <div class="empty-desc">添加分类和物品，轻松管理出行清单</div>
          <div class="empty-actions">
            <span v-if="canEdit" class="empty-action-btn" @click="addNewCategory">
              <el-icon><Plus /></el-icon>新增分类
            </span>
            <span class="empty-action-btn secondary" @click="openTemplateDialog" v-if="canEdit && loadTemplates().length > 0">
              <el-icon><FolderOpened /></el-icon>加载模板
            </span>
          </div>
        </div>
        <div v-else class="empty-guide">
          <div class="empty-icon">🔍</div>
          <div class="empty-title">没有匹配的物品</div>
          <div class="empty-desc">试试切换筛选条件或清除搜索</div>
        </div>
      </div>

      <!-- 底部留白 -->
      <div class="bottom-spacer"></div>

      <!-- ========== 底部固定操作栏 ========== -->
      <div class="bottom-bar">
        <el-button v-if="canEdit" class="bottom-btn check-all-btn" @click="toggleAll">
          <el-icon><component :is="allChecked ? 'Close' : 'Select'" /></el-icon>
          {{ allChecked ? '取消' : '全选' }}
        </el-button>
        <el-button v-if="canEdit" class="bottom-btn reset-btn" @click="clearAllItems">
          <el-icon><Delete /></el-icon>清空
        </el-button>
        <el-button class="bottom-btn copy-btn" @click="copyList">
          <el-icon><CopyDocument /></el-icon>复制
        </el-button>
        <el-dropdown trigger="click" @command="handleMore">
          <el-button class="bottom-btn more-btn">
            <el-icon><MoreFilled /></el-icon>
          </el-button>
          <template #dropdown>
            <el-dropdown-menu>
              <el-dropdown-item command="save">
                <el-icon><FolderAdd /></el-icon>保存模板
              </el-dropdown-item>
              <el-dropdown-item v-if="canEdit" command="load">
                <el-icon><FolderOpened /></el-icon>加载模板
              </el-dropdown-item>
            </el-dropdown-menu>
          </template>
        </el-dropdown>
      </div>
    </div>

    <!-- ========== 弹窗 ========== -->
    <AddItemDialog
      :visible="showItemDialog"
      :item="editTarget"
      :categories="availableCategories"
      @close="closeItemDialog"
      @save="saveItem"
    />

    <AddCategoryDialog
      :visible="showAddCategoryDialog"
      @close="showAddCategoryDialog = false"
      @save="saveNewCategory"
    />

    <CategoryManage
      :visible="showCategoryManage"
      :categories="memo.categories"
      @close="showCategoryManage = false"
      @save="saveCategories"
    />

    <MemberManage
      :visible="showMemberManage"
      :members="memo.members"
      @close="showMemberManage = false"
      @save="saveMembers"
    />

    <!-- 模板选择弹窗 -->
    <el-dialog v-model="showTemplateDialog" title="加载模板" width="400px" destroy-on-close>
      <div v-if="templates.length === 0" class="template-empty">
        <span>暂无保存的模板，点击底部「保存模板」创建</span>
      </div>
      <div v-else class="template-list">
        <div v-for="tpl in templates" :key="tpl.id" class="template-item" @click="loadTemplate(tpl)">
          <div class="tpl-info">
            <span class="tpl-name">{{ tpl.name }}</span>
            <span class="tpl-meta">{{ tpl.items.length }} 项物品 · {{ formatTplDate(tpl.createdAt) }}</span>
          </div>
          <span class="tpl-del" @click.stop="deleteTemplate(tpl.id)" title="删除模板">
            <el-icon><Delete /></el-icon>
          </span>
        </div>
      </div>
      <template #footer>
        <el-button @click="showTemplateDialog = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 备忘信息编辑弹窗 -->
    <el-dialog
      :model-value="showMemoEdit"
      title="编辑备忘信息"
      width="400px"
      destroy-on-close
      @close="showMemoEdit = false"
    >
      <el-form :model="memoEditForm" label-position="top" @submit.prevent>
        <el-form-item label="备忘标题" required>
          <el-input ref="titleInputRef" v-model="memoEditForm.title" placeholder="例如：三亚亲子游" maxlength="30" />
        </el-form-item>
        <el-form-item label="目的地">
          <el-input v-model="memoEditForm.destination" placeholder="例如：三亚" maxlength="20" />
        </el-form-item>
        <el-form-item label="出行日期">
          <el-date-picker
            v-model="memoEditForm.tripDate"
            type="date"
            placeholder="选择日期"
            value-format="YYYY-MM-DD"
            style="width: 100%"
            popper-class="tm-date-popper"
            :popper-options="PICKER_POPPER_OPTIONS"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="default" @click="showMemberManage = true; showMemoEdit = false">
            管理成员
          </el-button>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="showMemoEdit = false">取消</el-button>
        <el-button
          type="primary"
          @click="saveMemoInfo"
          :disabled="!memoEditForm.title.trim()"
        >保存</el-button>
      </template>
    </el-dialog>

    <!-- 本机备忘入云时撞上同名 → 覆盖 / 去改名 / 取消 -->
    <DuplicateTitleDialog
      :visible="showDuplicateDialog"
      :conflict="duplicateConflict"
      @cancel="handleDuplicateCancel"
      @rename="handleRename"
      @overwrite="handleOverwrite"
    />

  </div>
</template>

<script setup>
import { ref, reactive, computed, watch, onMounted, nextTick } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useStore } from 'vuex'
import { ArrowLeft, ArrowRight, Plus, Edit, Delete, EditPen, User, Select, Close, CopyDocument, Search, FolderAdd, FolderOpened, MoreFilled, Upload } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import ItemRow from './components/ItemRow.vue'
import AddItemDialog from './components/AddItemDialog.vue'
import AddCategoryDialog from './components/AddCategoryDialog.vue'
import CategoryManage from './components/CategoryManage.vue'
import MemberManage from './components/MemberManage.vue'
import DuplicateTitleDialog from './components/DuplicateTitleDialog.vue'
import { PICKER_POPPER_OPTIONS } from './pickerPopperOptions'
import {
  DEFAULT_CATEGORIES,
  DEFAULT_MEMBERS,
  CATEGORY_PRESETS,
  BABY_PRESETS,
  createEmptyMemo
} from './memoDefaults'
import {
  readLocalMemo,
  writeLocalMemo,
  writeDetailCache,
  readDetailCache,
  markLocalMemoSynced,
  hasLocalMemoContent
} from '@/utils/travelMemoLocal'
import { fetchMemoApi, createMemoApi, patchMemoApi, sendMemoOpsApi } from '@/api/travelMemo'

const route = useRoute()
const router = useRouter()
const store = useStore()

// ===================== 备忘来源 =====================
/*
 * 路由参数 id 决定这份数据从哪来、往哪存：
 *   'local' —— 本机备忘。未登录时它是唯一的一份；登录后它是尚未入云的草稿。
 *   其他值   —— 云端备忘 id（从历史列表点进来的）。
 */
const memoId = computed(() => String(route.params.id || 'local'))
const isLocalMemo = computed(() => memoId.value === 'local')
const isLoggedIn = computed(() => !!store.getters['auth/isLoggedIn'])

/*
 * 服务端在详情里回了 canEdit：家庭空间里别人的清单是 false。
 * 只读时整页的编辑入口都要收起来——界面上藏着，服务端也照样拦，这里只是别让人白点。
 */
const canEdit = computed(() => memo.canEdit !== false)

// ===================== 主数据 =====================
const memo = reactive({ ...createEmptyMemo(), id: 'memo_' + Date.now() })

// ===================== UI 状态 =====================
const activeCategories = ref([])
const activePresets = ref([])
const activeMemberFilter = ref('public')
const activeStatusFilter = ref('all')
const searchQuery = ref('')
const progressCollapsed = ref(false)
const showItemDialog = ref(false)
const showAddCategoryDialog = ref(false)
const showCategoryManage = ref(false)
const showMemberManage = ref(false)
const showMemoEdit = ref(false)
const editTarget = ref(null)
// 云端同步相关
const loading = ref(false)
const saving = ref(false)
const showDuplicateDialog = ref(false)
const duplicateConflict = ref(null)
const titleInputRef = ref(null)

const editingCatId = ref(null)
const editCatName = ref('')

const statusFilterTabs = [
  { key: 'all', label: '全部' },
  { key: 'unchecked', label: '未带' },
  { key: 'checked', label: '已带' }
]

const memoEditForm = ref({ title: '', destination: '', tripDate: '' })

// ===================== 辅助函数 =====================
function memberAvatarClass(m) {
  if (m.id === 'public') return 'avatar-public'
  if (m.type === 'baby') return 'avatar-baby'
  return 'avatar-me'
}


const checkedCount = computed(() =>
  (memo.items || []).filter(it => it.checked).length
)

const totalCount = computed(() => (memo.items || []).length)

const displayCheckedCount = computed(() => checkedCount.value)
const displayTotalCount = computed(() => totalCount.value)

const displayPercent = computed(() =>
  displayTotalCount.value > 0 ? Math.round((displayCheckedCount.value / displayTotalCount.value) * 100) : 0
)

const displayMembers = computed(() => {
  const items = memo.items || []
  const pubCatIds = new Set((memo.categories || []).filter(c => c.scope === 'public').map(c => c.id))
  const personalCatIds = new Set((memo.categories || []).filter(c => c.scope === 'personal').map(c => c.id))

  const pubItems = items.filter(it => pubCatIds.has(it.categoryId))
  const pubChecked = pubItems.filter(it => it.checked).length

  const list = [
    {
      id: 'public',
      name: '公共',
      checked: pubChecked,
      total: pubItems.length,
      percent: pubItems.length > 0 ? Math.round((pubChecked / pubItems.length) * 100) : 0
    }
  ]

  // 每个成员独立进度
  ;(memo.members || []).forEach(m => {
    const memberItems = items.filter(it => personalCatIds.has(it.categoryId) && it.assigneeId === m.id)
    const checked = memberItems.filter(it => it.checked).length
    const total = memberItems.length
    list.push({
      id: m.id,
      name: m.name,
      type: m.type || null,
      checked,
      total,
      percent: total > 0 ? Math.round((checked / total) * 100) : 0
    })
  })

  return list
})

function pctClass(pct) {
  if (pct === 0) return 'pct-0'
  if (pct < 50) return 'pct-low'
  if (pct < 100) return 'pct-high'
  return 'pct-full'
}

function pctTextClass(pct) {
  if (pct === 0) return 'pct-text-0'
  if (pct === 100) return 'pct-text-full'
  return ''
}

const filteredItems = computed(() => {
  let list = memo.items || []
  if (activeMemberFilter.value === 'public') {
    const pubCatIds = new Set((memo.categories || []).filter(c => c.scope === 'public').map(c => c.id))
    list = list.filter(it => pubCatIds.has(it.categoryId))
  } else if (activeMemberFilter.value) {
    const personalCatIds = new Set((memo.categories || []).filter(c => c.scope === 'personal').map(c => c.id))
    list = list.filter(it => personalCatIds.has(it.categoryId) && it.assigneeId === activeMemberFilter.value)
  }
  if (activeStatusFilter.value === 'checked') list = list.filter(it => it.checked)
  if (activeStatusFilter.value === 'unchecked') list = list.filter(it => !it.checked)
  if (searchQuery.value.trim()) {
    const q = searchQuery.value.trim().toLowerCase()
    list = list.filter(it => it.name.toLowerCase().includes(q) || (it.note || '').toLowerCase().includes(q))
  }
  return list
})

const availableCategories = computed(() => {
  let list = memo.categories || []
  if (activeMemberFilter.value === 'public') {
    list = list.filter(c => c.scope === 'public')
  } else if (activeMemberFilter.value) {
    list = list.filter(c => c.scope === 'personal')
  }
  return list.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))
})

const filteredCategories = computed(() => {
  let list = memo.categories || []
  if (activeMemberFilter.value === 'public') {
    list = list.filter(c => c.scope === 'public')
  } else if (activeMemberFilter.value) {
    list = list.filter(c => c.scope === 'personal')
  }
  return list.sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))
})

function getCatItems(catId) {
  return [...filteredItems.value.filter(it => it.categoryId === catId)]
    .sort((a, b) => (a.checked ? 1 : 0) - (b.checked ? 1 : 0))
}

function getCatChecked(catId) {
  return getCatItems(catId).filter(it => it.checked).length
}

function getCatTotal(catId) {
  return getCatItems(catId).length
}

function getPresetsForCat(cat) {
  const activeMember = (memo.members || []).find(m => m.id === activeMemberFilter.value)
  const isBabyView = activeMember && activeMember.type === 'baby'
  const sourcePresets = isBabyView ? BABY_PRESETS : CATEGORY_PRESETS
  const presets = sourcePresets[cat.name] || []
  if (presets.length === 0) return []
  const existing = new Set(
    (memo.items || [])
      .filter(it => it.categoryId === cat.id)
      .map(it => it.name)
  )
  return presets.filter(n => !existing.has(n))
}

function openQuickAdd(catId, name) {
  const assigneeId =
    activeMemberFilter.value && activeMemberFilter.value !== 'public'
      ? activeMemberFilter.value
      : null
  const item = {
    id: 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
    name,
    categoryId: catId,
    quantity: 1,
    checked: false,
    icon: '',
    note: '',
    assigneeId,
    sortOrder: memo.items.length
  }
  memo.items.push(item)
  queueOp({ op: 'item.add', item })
  persist()
}

// 手风琴切换
function toggleCategory(catId) {
  const idx = activeCategories.value.indexOf(catId)
  if (idx > -1) {
    activeCategories.value = activeCategories.value.filter(id => id !== catId)
  } else {
    activeCategories.value = [...activeCategories.value, catId]
  }
}

function togglePresets(catId) {
  const idx = activePresets.value.indexOf(catId)
  if (idx > -1) {
    activePresets.value = activePresets.value.filter(id => id !== catId)
  } else {
    activePresets.value = [...activePresets.value, catId]
  }
}

// ===================== 加载与持久化 =====================
onMounted(async () => {
  await loadMemo()
  // 列表页「去改名」跳过来时，直接把标题编辑打开
  if (route.query.edit === 'title') {
    showMemoEdit.value = true
  }
})

/** 老数据 / 云端数据统一过一遍，补齐可能缺失的字段 */
function normalizeMemo(raw) {
  const out = { ...createEmptyMemo(), ...(raw || {}) }
  if (!Array.isArray(out.categories) || out.categories.length === 0) {
    out.categories = JSON.parse(JSON.stringify(DEFAULT_CATEGORIES))
  }
  out.categories = out.categories.map(c => ({
    ...c,
    scope: c.scope || 'public',
    note: c.note || ''
  }))
  if (!Array.isArray(out.members) || out.members.length === 0) {
    out.members = DEFAULT_MEMBERS.map(m => ({ ...m }))
  }
  out.members = out.members.map(m => (
    (m.name === '宝宝' || m.id === 'member_baby_default')
      ? { ...m, type: m.type || 'baby', age: m.age || '1岁半' }
      : m
  ))
  if (!Array.isArray(out.items)) out.items = []
  return out
}

// 装载数据时会触发一次 watch 回写，用这个标记把那次忽略掉
let loadEchoPending = false

function applyMemo(data) {
  // 装载数据本身也会踩到 watch(memo.items)，这一次回写没有意义：
  // 云端模式下白推一次 PUT 会把 updatedAt 顶新，列表顺序就会莫名跳动。
  loadEchoPending = true
  Object.assign(memo, normalizeMemo(data))
  activeCategories.value = (memo.categories || []).map(c => c.id)
  nextTick(() => { loadEchoPending = false })
}

async function loadMemo() {
  // 切换清单前清掉待推送的操作队列，别把上一条的改动推到新打开的那条
  if (opTimer) {
    clearTimeout(opTimer)
    opTimer = null
  }
  opQueue = []
  opFailCount = 0

  if (isLocalMemo.value) {
    const local = readLocalMemo()
    // 本机这份已经入云了 → 直接看云端那条，避免同一份数据出现两个入口
    if (local && local.cloudId) {
      router.replace(`/lifeServices/travelMemo/detail/${local.cloudId}`)
      return
    }
    applyMemo(local)
    return
  }

  // 云端备忘：接口失败时回落到本机留的副本，至少不让用户看到空清单
  loading.value = true
  try {
    const res = await fetchMemoApi(memoId.value)
    if (res.success && res.data) {
      applyMemo(res.data)
      writeDetailCache(res.data)
    } else {
      fallbackToCache(res.error || '备忘不存在或已被删除')
    }
  } catch {
    fallbackToCache('网络异常，显示的是本机副本')
  } finally {
    loading.value = false
  }
}

function fallbackToCache(message) {
  const cached = readDetailCache(memoId.value)
  if (cached) {
    applyMemo(cached)
    ElMessage.warning(message)
  } else {
    ElMessage.error(message)
    router.replace('/lifeServices/travelMemo')
  }
}

// ===================== 云端同步：ops 增量队列 =====================
/*
 * 为什么不整块提交：两人同时改同一份清单时，后提交的会把先提交的整块盖掉。
 * 这里只把"改了什么"排队，服务端读到最新数据后逐条合并，并发改动互不影响。
 */
let opQueue = []
let opTimer = null
let opFailCount = 0

function queueOp(op) {
  if (isLocalMemo.value || !canEdit.value) return
  opQueue.push(op)
  if (opTimer) clearTimeout(opTimer)
  opTimer = setTimeout(flushOps, 500)
}

async function flushOps() {
  opTimer = null
  if (isLocalMemo.value || !memo.id || opQueue.length === 0) return

  const ops = opQueue
  opQueue = []

  try {
    const res = await sendMemoOpsApi(memo.id, { rev: memo.rev, ops })
    if (res.success && res.data?.memo) {
      opFailCount = 0
      applyMemo(res.data.memo)
      writeDetailCache({ ...memo })
      return
    }
    if (res.code === 'FORBIDDEN') {
      ElMessage.warning('这份清单你没有修改权限')
      return
    }
    throw new Error(res.error || '同步失败')
  } catch {
    // 失败放回队列退避重试；连续失败几次后就不再反复打扰用户
    opQueue = [...ops, ...opQueue]
    opFailCount++
    if (opFailCount <= 3) {
      ElMessage.warning('改动未同步到云端，稍后自动重试')
      if (opTimer) clearTimeout(opTimer)
      opTimer = setTimeout(flushOps, 3000 * opFailCount)
    } else {
      ElMessage.error('云端同步失败，请检查网络后重新打开这份清单')
    }
  }
}

function persist() {
  // 装载数据引起的回写忽略一次（否则每次打开云端备忘都会白写一次）
  if (loadEchoPending) {
    loadEchoPending = false
    return
  }

  memo.updatedAt = new Date().toISOString()

  if (isLocalMemo.value) {
    writeLocalMemo({ ...memo })
    return
  }

  // 云端清单：本机留一份副本（单独 key），改动由各操作点入队推送
  writeDetailCache({ ...memo })
}

watch(
  () => memo.items,
  () => persist(),
  { deep: true }
)

watch(
  () => memo.members,
  (members) => {
    if (activeMemberFilter.value && activeMemberFilter.value !== 'public') {
      if (!(members || []).find(m => m.id === activeMemberFilter.value)) {
        activeMemberFilter.value = 'public'
      }
    }
  },
  { deep: true }
)

// ===================== 物品操作 =====================
function toggleItem(itemId) {
  if (!canEdit.value) {
    ElMessage.info('这是家人的清单，只能查看')
    return
  }
  const item = (memo.items || []).find(it => it.id === itemId)
  if (!item) return
  item.checked = !item.checked
  queueOp({ op: 'item.toggle', id: item.id, checked: item.checked })
  persist()
}

function handleQtyChange(itemId, delta) {
  if (!canEdit.value) return
  const item = (memo.items || []).find(it => it.id === itemId)
  if (!item) return
  item.quantity = Math.max(1, Math.min(99, (item.quantity || 1) + delta))
  queueOp({ op: 'item.update', id: item.id, patch: { quantity: item.quantity } })
  persist()
}

function openAddItemForCat(catId) {
  const assigneeId =
    activeMemberFilter.value && activeMemberFilter.value !== 'public'
      ? activeMemberFilter.value
      : null
  editTarget.value = { categoryId: catId, assigneeId }
  showItemDialog.value = true
}

function openEditItem(item) {
  editTarget.value = item
  showItemDialog.value = true
}

function closeItemDialog() {
  showItemDialog.value = false
  editTarget.value = null
}

function saveItem(formData) {
  if (editTarget.value?.id) {
    const idx = memo.items.findIndex(it => it.id === editTarget.value.id)
    if (idx !== -1) {
      const patch = { ...formData }
      memo.items[idx] = { ...memo.items[idx], ...patch }
      queueOp({ op: 'item.update', id: editTarget.value.id, patch })
    }
  } else {
    const item = {
      id: 'item_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      ...formData,
      checked: false,
      sortOrder: memo.items.length
    }
    memo.items.push(item)
    queueOp({ op: 'item.add', item })
  }
  persist()
  closeItemDialog()
}

function deleteItem(itemId) {
  if (!canEdit.value) return
  ElMessageBox.confirm('确定删除这个物品吗？', '确认', {
    confirmButtonText: '删除',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(() => {
    memo.items = memo.items.filter(it => it.id !== itemId)
    queueOp({ op: 'item.delete', id: itemId })
    persist()
    ElMessage.success('已删除')
  }).catch(() => {})
}

const allChecked = computed(() =>
  filteredItems.value.length > 0 && filteredItems.value.every(it => it.checked)
)

function toggleAll() {
  if (!canEdit.value) {
    ElMessage.info('这是家人的清单，只能查看')
    return
  }
  const list = filteredItems.value
  if (list.length === 0) {
    ElMessage.info('当前视图暂无物品')
    return
  }
  const target = !allChecked.value
  list.forEach(it => {
    it.checked = target
    queueOp({ op: 'item.toggle', id: it.id, checked: target })
  })
  persist()
  const label = getFilterLabel()
  ElMessage.success(target ? (label ? `「${label}」已全部勾选` : '已全部勾选') : (label ? `「${label}」已全部取消` : '已全部取消'))
}

function clearAllItems() {
  if (!canEdit.value) {
    ElMessage.info('这是家人的清单，只能查看')
    return
  }
  if (!memo.items || memo.items.length === 0) {
    ElMessage.info('暂无物品')
    return
  }
  const count = memo.items.length
  ElMessageBox.confirm(
    `确定要删除全部 ${count} 项物品吗？此操作不可恢复。`,
    '清空清单',
    { confirmButtonText: '确认清空', cancelButtonText: '取消', type: 'error' }
  ).then(() => {
    const ids = (memo.items || []).map(it => it.id)
    memo.items = []
    ids.forEach(id => queueOp({ op: 'item.delete', id }))
    persist()
    ElMessage.success(`已清空 ${count} 项物品`)
  }).catch(() => {})
}

function handleMore(cmd) {
  if (cmd === 'save') saveAsTemplate()
  else if (cmd === 'load') openTemplateDialog()
}

function copyList() {
  const list = filteredItems.value
  if (list.length === 0) {
    ElMessage.info('当前视图暂无物品可复制')
    return
  }
  const cats = filteredCategories.value
  const checked = list.filter(it => it.checked).length
  const lines = []

  // 头部信息
  const filterLabel = getFilterLabel()
  lines.push(memo.title ? `📋 ${memo.title}` : '📋 出行清单')
  if (filterLabel) lines.push(`👤 ${filterLabel}`)
  if (memo.destination) lines.push(`📍 目的地：${memo.destination}`)
  if (memo.tripDate) lines.push(`📅 出行日期：${memo.tripDate}`)
  lines.push(`📊 进度：${checked}/${list.length}（${Math.round((checked / list.length) * 100)}%）`)

  // 按分类输出（只看当前视图中有物品的分类）
  cats.forEach(cat => {
    const catItems = list.filter(it => it.categoryId === cat.id)
    if (catItems.length === 0) return
    const catChecked = catItems.filter(it => it.checked).length
    lines.push('')
    lines.push(`── ${cat.name}（${catChecked}/${catItems.length}）──`)
    catItems.forEach(it => {
      const status = it.checked ? '✅' : '⬜'
      const qty = it.quantity > 1 ? ` ×${it.quantity}` : ''
      const note = it.note ? ` — ${it.note}` : ''
      lines.push(`  ${status} ${it.name}${qty}${note}`)
    })
  })

  const text = lines.join('\n')
  copyToClipboard(text)
}

function getFilterLabel() {
  const parts = []
  if (activeMemberFilter.value === 'public') {
    parts.push('公共物品')
  } else if (activeMemberFilter.value) {
    const m = (memo.members || []).find(mb => mb.id === activeMemberFilter.value)
    parts.push(m ? m.name : '个人')
  }
  if (activeStatusFilter.value === 'checked') parts.push('已勾选')
  if (activeStatusFilter.value === 'unchecked') parts.push('未勾选')
  return parts.join(' · ')
}

function copyToClipboard(text) {
  navigator.clipboard.writeText(text).then(() => {
    ElMessage.success('清单已复制到剪贴板')
  }).catch(() => {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
    ElMessage.success('清单已复制到剪贴板')
  })
}

// ===================== 模板保存/加载 =====================
const TEMPLATES_KEY = 'travel_memo_templates'
const showTemplateDialog = ref(false)
const templates = ref([])

function openTemplateDialog() {
  templates.value = loadTemplates()
  showTemplateDialog.value = true
}

function saveAsTemplate() {
  if (!memo.items || memo.items.length === 0) {
    ElMessage.info('暂无物品可保存为模板')
    return
  }
  const tpls = loadTemplates()
  const name = memo.title || `模板_${new Date().toLocaleDateString()}`
  let finalName = name
  let idx = 1
  while (tpls.find(t => t.name === finalName)) {
    finalName = `${name}(${idx})`
    idx++
  }
  tpls.push({
    id: 'tpl_' + Date.now(),
    name: finalName,
    categories: JSON.parse(JSON.stringify(memo.categories || [])),
    items: JSON.parse(JSON.stringify(memo.items || [])).map(it => ({ ...it, checked: false })),
    createdAt: new Date().toISOString()
  })
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(tpls))
  ElMessage.success(`已保存模板「${finalName}」`)
}

function loadTemplate(tpl) {
  ElMessageBox.confirm(
    `确定加载模板「${tpl.name}」吗？当前所有物品将被替换。`,
    '加载模板',
    { confirmButtonText: '确认加载', cancelButtonText: '取消', type: 'warning' }
  ).then(() => {
    applyTemplateToMemo(tpl)
    ElMessage.success(`已加载模板「${tpl.name}」`)
  }).catch(() => {})
}

function deleteTemplate(tplId) {
  const tpls = loadTemplates()
  const updated = tpls.filter(t => t.id !== tplId)
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(updated))
  templates.value = updated
  ElMessage.success('模板已删除')
}

function loadTemplates() {
  try {
    return JSON.parse(localStorage.getItem(TEMPLATES_KEY) || '[]')
  } catch { return [] }
}

function formatTplDate(dateStr) {
  if (!dateStr) return ''
  const d = new Date(dateStr)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// ===================== 分类管理 =====================
function startEditCat(cat) {
  editingCatId.value = cat.id
  editCatName.value = cat.name
}

function saveCatName(cat) {
  if (editCatName.value.trim() && editCatName.value.trim() !== cat.name) {
    cat.name = editCatName.value.trim()
    queueOp({ op: 'memo.categories', categories: JSON.parse(JSON.stringify(memo.categories || [])) })
    persist()
  }
  editingCatId.value = null
  editCatName.value = ''
}

function deleteCategory(cat) {
  if (!canEdit.value) return
  if ((memo.categories || []).length <= 1) {
    ElMessage.warning('至少保留一个分类')
    return
  }
  ElMessageBox.confirm(`确定删除「${cat.name}」分类吗？其下的物品将移到第一个分类。`, '确认删除', {
    confirmButtonText: '删除',
    cancelButtonText: '取消',
    type: 'warning'
  }).then(() => {
    const firstCatId = (memo.categories || []).find(c => c.id !== cat.id)?.id
    ;(memo.items || []).forEach(item => {
      if (item.categoryId === cat.id) {
        item.categoryId = firstCatId
        queueOp({ op: 'item.update', id: item.id, patch: { categoryId: firstCatId } })
      }
    })
    memo.categories = (memo.categories || []).filter(c => c.id !== cat.id)
    queueOp({ op: 'memo.categories', categories: JSON.parse(JSON.stringify(memo.categories)) })
    activeCategories.value = activeCategories.value.filter(id => id !== cat.id)
    persist()
    ElMessage.success('已删除')
  }).catch(() => {})
}

function addNewCategory() {
  showAddCategoryDialog.value = true
}

function saveNewCategory(formData) {
  const scope = activeMemberFilter.value === 'public' ? 'public' : 'personal'
  const newCat = {
    id: 'cat_' + Date.now(),
    name: formData.name,
    icon: '',
    note: formData.note || '',
    sortOrder: (memo.categories || []).length,
    scope
  }
  memo.categories = [...(memo.categories || []), newCat]
  queueOp({ op: 'memo.categories', categories: JSON.parse(JSON.stringify(memo.categories)) })
  showAddCategoryDialog.value = false
  persist()
  nextTick(() => {
    activeCategories.value = [...activeCategories.value, newCat.id]
  })
}

function saveCategories(categories) {
  const newIds = new Set(categories.map(c => c.id))
  ;(memo.items || []).forEach(item => {
    if (!newIds.has(item.categoryId)) {
      item.categoryId = categories[0]?.id || ''
      queueOp({ op: 'item.update', id: item.id, patch: { categoryId: item.categoryId } })
    }
  })
  memo.categories = categories
  queueOp({ op: 'memo.categories', categories: JSON.parse(JSON.stringify(categories)) })
  persist()
  showCategoryManage.value = false
  ElMessage.success('分类已更新')
}

// ===================== 成员管理 =====================
function saveMembers(members) {
  memo.members = members
  queueOp({ op: 'memo.members', members: JSON.parse(JSON.stringify(members)) })
  persist()
  showMemberManage.value = false
  ElMessage.success('成员已更新')
}

// ===================== 备忘信息编辑 =====================
watch(showMemoEdit, (val) => {
  if (val) {
    memoEditForm.value = {
      title: memo.title || '',
      destination: memo.destination || '',
      tripDate: memo.tripDate || ''
    }
    // 「去改名」会直接打开这个弹窗，顺手把光标放到标题上
    nextTick(() => {
      setTimeout(() => titleInputRef.value?.focus?.(), 200)
    })
  }
})

async function saveMemoInfo() {
  const title = memoEditForm.value.title.trim()
  if (!title) return

  // 本机那份没有云端记录，直接落本地
  if (isLocalMemo.value) {
    memo.title = title
    memo.destination = memoEditForm.value.destination.trim()
    memo.tripDate = memoEditForm.value.tripDate || ''
    persist()
    showMemoEdit.value = false
    ElMessage.success('已保存')
    return
  }

  // 云端清单：标题走 PATCH（服务端要在这里查重名），不是 ops
  try {
    const res = await patchMemoApi(memo.id, {
      title,
      destination: memoEditForm.value.destination.trim(),
      tripDate: memoEditForm.value.tripDate || ''
    })
    if (res.success && res.data) {
      applyMemo(res.data)
      writeDetailCache({ ...memo })
      showMemoEdit.value = false
      ElMessage.success('已保存')
      return
    }
    if (res.code === 'DUPLICATE_TITLE') {
      ElMessage.warning('同一处已经有同名的清单了，换个名字吧')
      return
    }
    ElMessage.error(res.error || '保存失败')
  } catch {
    ElMessage.error('保存失败，请检查网络')
  }
}

// ===================== 本机备忘 → 云端 =====================
/** 只有「本机草稿 + 已登录」才需要这个动作 */
const canSaveToCloud = computed(() => isLocalMemo.value && isLoggedIn.value)

async function saveToCloud() {
  if (saving.value) return
  if (!hasLocalMemoContent(memo)) {
    ElMessage.info('先给这份备忘添点内容再保存吧')
    return
  }

  saving.value = true
  try {
    const res = await createMemoApi({ title: memo.title || '未命名行程', data: { ...memo } })
    if (res.success && res.data) {
      finishSync(res.data, '已保存到云端')
      return
    }
    if (res.code === 'DUPLICATE_TITLE') {
      // 云端已有同名 → 交给用户决定「覆盖 / 去改名 / 取消」
      duplicateConflict.value = res.conflict || null
      showDuplicateDialog.value = true
      return
    }
    ElMessage.error(res.error || '保存到云端失败')
  } catch {
    ElMessage.error('保存到云端失败，请检查网络')
  } finally {
    saving.value = false
  }
}

/** 覆盖云端同名那条：把本机这份整体写进去 */
async function handleOverwrite() {
  const target = duplicateConflict.value
  showDuplicateDialog.value = false
  if (!target?.id) return

  saving.value = true
  try {
    // 覆盖是用户明确点过的一次性动作，不是并发编辑路径，所以走整块替换 op
    const res = await sendMemoOpsApi(target.id, {
      ops: [{
        op: 'memo.replace',
        data: { items: memo.items || [], categories: memo.categories || [], members: memo.members || [] }
      }]
    })
    if (res.success && res.data?.memo) {
      finishSync(res.data.memo, `已覆盖云端清单「${res.data.memo.title}」`)
    } else {
      ElMessage.error(res.error || '覆盖失败')
    }
  } catch {
    ElMessage.error('覆盖失败，请检查网络')
  } finally {
    saving.value = false
  }
}

/** 去改名：关掉弹窗，直接打开标题编辑 */
function handleRename() {
  showDuplicateDialog.value = false
  showMemoEdit.value = true
}

function handleDuplicateCancel() {
  showDuplicateDialog.value = false
  duplicateConflict.value = null
}

/**
 * 加载模板 = 用模板内容整体替换当前清单。
 * 云端清单不能整块覆盖（会盖掉家人同时做的改动），所以这里翻译成差分 ops：
 * 删掉现有物品 → 加上模板物品 → 换分类结构。
 */
function applyTemplateToMemo(tpl) {
  const newItems = JSON.parse(JSON.stringify(tpl.items || [])).map(it => ({ ...it, checked: false }))
  const newCats = JSON.parse(JSON.stringify(tpl.categories || []))

  const ops = []
  ;(memo.items || []).forEach(it => ops.push({ op: 'item.delete', id: it.id }))
  newItems.forEach(it => ops.push({ op: 'item.add', item: it }))
  ops.push({ op: 'memo.categories', categories: newCats })

  memo.items = newItems
  memo.categories = newCats
  activeCategories.value = (memo.categories || []).map(c => c.id)
  ops.forEach(op => queueOp(op))
  persist()
}

/** 入云成功：本机草稿打上标记，页面切到云端那条继续编辑 */
function finishSync(cloudMemo, message) {
  markLocalMemoSynced(cloudMemo.id)
  duplicateConflict.value = null
  ElMessage.success(message)
  router.replace(`/lifeServices/travelMemo/detail/${cloudMemo.id}`)
}

function goBack() {
  router.push('/lifeServices/travelMemo')
}

// 同一组件内切换备忘（列表点不同卡片 / 入云后换 id）时重新取数
watch(() => route.params.id, () => {
  loadMemo()
})
</script>

<style lang="scss" scoped src="./index.scss"></style>
<style lang="scss" src="./index-global.scss"></style>
