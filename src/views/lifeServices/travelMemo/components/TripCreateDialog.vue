<template>
  <el-dialog
    :model-value="visible"
    :title="isEdit ? '编辑出行' : '新建出行'"
    class="tm-dialog tm-trip-dialog"
    width="420px"
    :close-on-click-modal="false"
    destroy-on-close
    @close="$emit('close')"
  >
    <el-form label-position="top" @submit.prevent>
      <el-form-item label="出行名称" required>
        <el-input v-model="form.name" placeholder="例如：五一三亚" maxlength="30" />
      </el-form-item>
      <el-form-item label="目的地">
        <el-input v-model="form.destination" placeholder="例如：三亚" maxlength="20" />
      </el-form-item>
      <el-form-item label="出行日期">
        <el-date-picker
          v-model="form.tripDate"
          type="date"
          placeholder="选择日期"
          value-format="YYYY-MM-DD"
          style="width: 100%"
          popper-class="tm-date-popper"
          :popper-options="PICKER_POPPER_OPTIONS"
        />
      </el-form-item>

      <el-form-item label="这次谁一起去">
        <!-- 自己写一个两档开关：Element 的 radio-button 在暗色下的边框会被相邻项盖掉 -->
        <div class="scope-switch">
          <span class="scope-opt" :class="{ on: !isOnlyMe }" @click="form.memberScope = 'all'">全家人</span>
          <span class="scope-opt" :class="{ on: isOnlyMe }" @click="form.memberScope = 'me'">只有我</span>
        </div>
        <div class="scope-hint">{{ scopeHint }}</div>
      </el-form-item>

      <!-- 「只有我」时整块都不需要：没有别人，也就没有公共与虚拟成员 -->
      <el-form-item v-if="!isOnlyMe" label="要哪些清单">
        <div class="pick-row">
          <span
            class="pick-chip"
            :class="{ on: form.withPublic }"
            @click="form.withPublic = !form.withPublic"
          >公共清单</span>
          <span
            v-for="p in PRESET_MEMBERS"
            :key="p.name"
            class="pick-chip"
            :class="{ on: hasPreset(p.name) }"
            @click="togglePreset(p)"
          >{{ p.name }}</span>
          <span v-if="canEditMembers" class="pick-chip add" @click="addVirtual">
            <el-icon><Plus /></el-icon>其他
          </span>
        </div>

        <div v-for="(m, idx) in customMembers" :key="idx" class="vm-row">
          <el-input v-model="m.emoji" class="vm-emoji" maxlength="2" />
          <el-input v-model="m.name" class="vm-name" placeholder="称呼" maxlength="10" />
          <el-checkbox v-model="m.useBabyTemplate" class="vm-tpl">宝宝清单</el-checkbox>
          <span v-if="canEditMembers" class="vm-del" @click="removeVirtual(m)">✕</span>
        </div>

        <div class="scope-hint">
          {{ canEditMembers ? '没账号的（小孩、老人）点一下加上' : '只有出行创建者可以增删成员' }}
        </div>
      </el-form-item>
    </el-form>

    <template #footer>
      <el-button @click="$emit('close')">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submit">
        {{ isEdit ? '保存' : '创建' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { createTripApi, updateTripApi, updateTripMembersApi } from '@/api/travelTrip'
import { createBabyMemoTemplate, createDefaultMemoTemplate } from '../memoDefaults'
import { PICKER_POPPER_OPTIONS } from '../pickerPopperOptions'

const props = defineProps({
  visible: { type: Boolean, default: false },
  /** 我参与的家庭列表，用于确定出行归到哪个家庭 */
  families: { type: Array, default: () => [] },
  /** 传了 trip 就是编辑模式（列表卡片上的「编辑」用） */
  trip: { type: Object, default: null },
  /** 只有创建者能改虚拟成员名单；编辑模式由调用方按 canEditTrip 传进来 */
  canEditMembers: { type: Boolean, default: true },
  /**
   * 复制出行时的新建预填（列表卡片的「创建相同出行」用）
   * { name, destination, tripDate, memberScope, withPublic, virtualMembers, virtualTemplates,
   *   myTemplate, publicTemplate } —— 模板里的 checked 已归零
   */
  prefill: { type: Object, default: null }
})

const emit = defineEmits(['close', 'created', 'updated'])

const submitting = ref(false)
const isEdit = computed(() => !!props.trip?.id)
const isOnlyMe = computed(() => form.value.memberScope === 'me')

/** 常用的一次性成员：点一下加上，再点一下去掉（名字固定，省得每次敲） */
const PRESET_MEMBERS = [
  { name: '宝宝', emoji: '👶', useBabyTemplate: true },
  { name: '老人', emoji: '👴', useBabyTemplate: false }
]

// 一行放得下才不折行 —— 弹窗只有 420px，超过 28 个字就会换行
const scopeHint = computed(() => isOnlyMe.value
  ? '只有你一份清单，家人看不到'
  : '各自一份清单，共用物品放公共')

function emptyForm() {
  return {
    name: '',
    destination: '',
    tripDate: '',
    familyId: props.families[0]?.familyId || '',
    // 默认"全家人 + 公共清单"＝原来的行为；想一个人去就切成「只有我」
    memberScope: 'all',
    withPublic: true,
    // 不预设任何虚拟成员：有的家里没有小孩，凭空多一个「宝宝」是干扰，要谁现加
    virtualMembers: []
  }
}

function editFormOf(trip) {
  return {
    name: trip.name || '',
    destination: trip.destination || '',
    tripDate: trip.tripDate || '',
    familyId: trip.familyId || props.families[0]?.familyId || '',
    memberScope: trip.memberScope === 'me' ? 'me' : 'all',
    withPublic: trip.withPublic !== false,
    // 带 id 一起回传，否则服务端会当成"新成员"把旧成员连清单一起删掉；
    // useBabyTemplate 也要原样带回去，它是"这个成员用不用宝宝模板"的唯一标记
    virtualMembers: (trip.virtualMembers || []).map(v => ({ ...v, useBabyTemplate: !!v.useBabyTemplate, ...markPreset(v) }))
  }
}

/** 复制出行：拿源出行的结构当初始值，虚拟成员各自带着自己那份模板 */
function formFromPrefill(p) {
  return {
    name: p.name || '',
    destination: p.destination || '',
    tripDate: p.tripDate || '',
    familyId: p.familyId || props.families[0]?.familyId || '',
    memberScope: p.memberScope === 'me' ? 'me' : 'all',
    withPublic: p.withPublic !== false,
    virtualMembers: (p.virtualMembers || []).map(v => ({
      id: v.id,
      name: v.name,
      emoji: v.emoji,
      useBabyTemplate: !!v.useBabyTemplate,
      template: p.virtualTemplates?.[v.id],
      ...markPreset(v)
    }))
  }
}

/** 已有的成员里，名字对上预设的就当成预设格显示（复制/编辑时不至于变成一行自由成员） */
function markPreset(v) {
  const hit = PRESET_MEMBERS.find(p => p.name === String(v.name || '').trim())
  return hit ? { presetName: hit.name } : {}
}

const form = ref(emptyForm())

watch(() => props.visible, (val) => {
  if (!val) return
  if (props.trip) form.value = editFormOf(props.trip)
  else if (props.prefill) form.value = formFromPrefill(props.prefill)
  else form.value = emptyForm()
})

/** 预设成员（宝宝/老人）用 presetName 记住身份：名字改了也还认得出它是哪一格 */
function hasPreset(name) {
  return form.value.virtualMembers.some(m => m.presetName === name)
}

function togglePreset(p) {
  const idx = form.value.virtualMembers.findIndex(m => m.presetName === p.name)
  if (idx > -1) {
    form.value.virtualMembers.splice(idx, 1)
    return
  }
  form.value.virtualMembers.push({
    name: p.name,
    emoji: p.emoji,
    useBabyTemplate: p.useBabyTemplate,
    presetName: p.name
  })
}

/** 手动加的成员（不是宝宝/老人那两个预设格） */
const customMembers = computed(() => form.value.virtualMembers.filter(m => !m.presetName))

function addVirtual() {
  form.value.virtualMembers.push({ name: '', emoji: '🧒', useBabyTemplate: false })
}

function removeVirtual(m) {
  const idx = form.value.virtualMembers.indexOf(m)
  if (idx > -1) form.value.virtualMembers.splice(idx, 1)
}

/** 只有新建时才是"新名单"，编辑时要保留成员 id 与"用不用宝宝模板" */
function collectVirtualMembers() {
  return form.value.virtualMembers
    .filter(m => String(m.name || '').trim())
    .map(m => ({
      ...(m.id ? { id: m.id } : {}),
      name: String(m.name).trim(),
      emoji: m.emoji || '',
      useBabyTemplate: !!m.useBabyTemplate,
      // 复制场景下成员自带模板，优先用它；否则按"宝宝清单"复选框现生成
      template: !isEdit.value
        ? (m.template || (m.useBabyTemplate ? createBabyMemoTemplate() : undefined))
        : undefined
    }))
}

async function submit() {
  if (!form.value.name.trim()) {
    ElMessage.warning('给这次出行起个名字吧')
    return
  }
  if (!isEdit.value && !form.value.familyId) {
    ElMessage.warning('请先创建或加入一个家庭')
    return
  }

  // 「只有我」：新建的出行不带虚拟成员（没有别人），公共清单也不需要
  const virtualMembers = isOnlyMe.value && !isEdit.value ? [] : collectVirtualMembers()
  const wantPublic = form.value.memberScope !== 'me' && form.value.withPublic

  submitting.value = true
  try {
    if (isEdit.value) {
      const res = await updateTripApi(props.trip.id, {
        name: form.value.name.trim(),
        destination: form.value.destination.trim(),
        tripDate: form.value.tripDate || ''
      })
      if (!res.success) {
        ElMessage.error(res.error || '保存失败')
        return
      }
      if (props.canEditMembers) {
        const res2 = await updateTripMembersApi(props.trip.id, {
          // presetName 只是前端的标记，别往服务端塞
          virtualMembers: virtualMembers.map(({ template, presetName, ...rest }) => rest),
          memberScope: form.value.memberScope,
          withPublic: wantPublic,
          // 从"不要公共"改回"要公共"时服务端要用它补建那份清单
          publicTemplate: createDefaultMemoTemplate('public')
        })
        if (!res2.success) {
          ElMessage.error(res2.error || '成员保存失败')
          return
        }
      }
      emit('updated', res.data || null)
      return
    }

    const res = await createTripApi({
      name: form.value.name.trim(),
      destination: form.value.destination.trim(),
      tripDate: form.value.tripDate || '',
      familyId: form.value.familyId,
      virtualMembers,
      memberScope: form.value.memberScope,
      withPublic: wantPublic,
      // 初始分类与物品由前端给（服务端不内置一份，免得两处各维护一套默认清单）；
      // 复制出来的出行用它自己那份，其余用默认
      myTemplate: props.prefill?.myTemplate || createDefaultMemoTemplate('personal'),
      publicTemplate: props.prefill?.publicTemplate || createDefaultMemoTemplate('public')
    })
    if (res.success && res.data) {
      emit('created', res.data.trip)
    } else {
      ElMessage.error(res.error || '创建失败')
    }
  } catch {
    ElMessage.error('保存失败，请检查网络')
  } finally {
    submitting.value = false
  }
}
</script>

<style lang="scss" scoped>
// 「全家人 / 只有我」两档开关
.scope-switch {
  display: inline-flex;
  gap: 3px;
  padding: 3px;
  border-radius: 12px;
  background: #f1f5f9;
}

.scope-opt {
  padding: 4px 14px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.6;
  color: #64748b;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: color 0.18s, background 0.18s;

  &:hover { color: #6366f1; }

  &.on {
    color: #fff;
    background: #6366f1;
  }
}

/*
 * 「要哪些清单」那一行：公共 / 宝宝 / 老人 / 其他
 * 用"描边 = 没选 / 实心 = 选了"来区分，不用灰底 —— 灰底在暗色下会变成
 * 一块比背景还亮的方块，看着像禁用项。
 */
.pick-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
  margin-bottom: 10px;
}

.pick-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.6;
  color: #64748b;
  background: transparent;
  border: 1px solid #e2e8f0;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  transition: color 0.18s, border-color 0.18s, background 0.18s;

  .el-icon { font-size: 13px; }

  &:hover {
    color: #6366f1;
    border-color: #6366f1;
    background: rgba(99, 102, 241, 0.06);
  }

  &:active { transform: translateY(1px); }

  &.on {
    color: #fff;
    background: #6366f1;
    border-color: #6366f1;

    &:hover { background: #4f46e5; border-color: #4f46e5; }
  }

  &.add {
    color: #6366f1;
    border-style: dashed;
    border-color: rgba(99, 102, 241, 0.45);
    background: rgba(99, 102, 241, 0.04);

    &:hover { background: rgba(99, 102, 241, 0.12); }
  }
}

.vm-row {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  margin-bottom: 8px;
}

.vm-emoji {
  width: 52px;
  flex: none;
}

.vm-name {
  flex: 1;
  min-width: 0;
}

.vm-tpl {
  flex: none;
  font-size: 12px;
}

.vm-del {
  flex: none;
  color: #cbd5e1;
  cursor: pointer;
  padding: 0 4px;

  &:hover { color: #ef4444; }
}

/*
 * el-form-item__content 是 flex 行（flex-wrap: wrap），所以要靠 width: 100%
 * 才能强制自己占满一行 —— 否则它会和左边那个开关挤在同一行里。
 */
.scope-hint {
  width: 100%;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #94a3b8;
}


</style>

<!-- el-dialog 被 teleport 到 body，尺寸/暗色只能用非 scoped 块 -->
<style lang="scss">
.tm-trip-dialog.el-dialog {
  display: flex;
  flex-direction: column;
  max-height: 88vh;
  border-radius: 16px;
}

/*
 * 弹窗里的 Element 组件统一用模块品牌色。
 * 默认是 Element 的蓝（#409eff），跟这一片的紫（分类卡、编辑胶囊都是 #6366f1）不搭；
 * 而模块那份紫色覆盖写在 index-global.scss 里，没打开过单清单详情页就不生效。
 * 改这几个变量，单选框、主按钮、日期选择器的高亮会一起跟着变。
 */
.tm-trip-dialog {
  --el-color-primary: #6366f1;
  --el-color-primary-light-3: #818cf8;
  --el-color-primary-light-5: #a5b4fc;
  --el-color-primary-light-7: #c7d2fe;
  --el-color-primary-light-8: #ddd6fe;
  --el-color-primary-light-9: #eef2ff;
  --el-color-primary-dark-2: #4f46e5;
}

// 内容多时让内容区自己滚，头部与按钮始终留在视野里
.tm-trip-dialog .el-dialog__body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}

.tm-trip-dialog .el-dialog__footer {
  flex: none;
}

.tm-trip-dialog .vm-del {
  flex: none;
  color: #cbd5e1;
  cursor: pointer;
  padding: 0 4px;

  &:hover { color: #ef4444; }
}

// 手机端：width="420px" 会顶出屏幕
@media (max-width: 768px) {
  .tm-trip-dialog.el-dialog {
    width: calc(100vw - 32px) !important;
    max-width: 460px;
    min-width: 0 !important;
    margin: 8vh auto 20px !important;
  }

  .tm-trip-dialog .el-dialog__body {
    padding: 16px 16px 8px;
  }

  .tm-trip-dialog .el-dialog__footer {
    padding: 8px 16px 16px;
  }

  .tm-trip-dialog .vm-row {
    flex-wrap: wrap;
  }

  .tm-trip-dialog .vm-tpl {
    margin-left: 58px;
  }
}

// ==================== 夜间模式 ====================
html.dark-mode {
  .tm-trip-dialog.el-dialog {
    background: #1a1a2e;
    box-shadow: 0 8px 40px rgba(0, 0, 0, 0.5);
  }

  .tm-trip-dialog .el-dialog__title { color: #e2dee9; }
  .tm-trip-dialog .el-dialog__header { border-bottom: 1px solid #2d2d4a; }
  .tm-trip-dialog .el-dialog__close {
    color: #64748b;
    &:hover { color: #e2dee9; }
  }
  .tm-trip-dialog .el-form-item__label { color: #94a3b8; }
  .tm-trip-dialog .el-checkbox__label { color: #94a3b8; }
  .tm-trip-dialog .el-date-editor.el-input__wrapper { background: #252540; }
  .tm-trip-dialog .scope-hint { color: #64748b; }

  .tm-trip-dialog .scope-switch { background: #1e1e3c; }
  .tm-trip-dialog .scope-opt {
    color: #94a3b8;

    &:hover { color: #a78bfa; }

    &.on {
      color: #fff;
      background: #6366f1;
    }
  }
  .tm-trip-dialog .vm-del {
    color: #4a4a6a;
    &:hover { color: #f87171; }
  }

  // 「要哪些清单」的开关：未选 = 描边，选中 = 实心
  .tm-trip-dialog .pick-chip {
    color: #94a3b8;
    background: transparent;
    border-color: #3d3d5c;

    &:hover {
      color: #a78bfa;
      border-color: #a78bfa;
      background: rgba(124, 58, 237, 0.12);
    }

    &.on {
      color: #fff;
      background: #6366f1;
      border-color: #6366f1;

      &:hover { background: #818cf8; border-color: #818cf8; color: #fff; }
    }

    &.add {
      color: #a78bfa;
      border-style: dashed;
      border-color: rgba(167, 139, 250, 0.45);
      background: rgba(124, 58, 237, 0.08);

      &:hover { background: rgba(124, 58, 237, 0.2); }
    }
  }
}
</style>
