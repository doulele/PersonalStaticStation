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
        <div class="scope-row">
          <el-radio-group v-model="form.memberScope" size="small">
            <el-radio-button value="all">全家人</el-radio-button>
            <el-radio-button value="me">只有我</el-radio-button>
          </el-radio-group>
          <el-checkbox v-model="form.withPublic" class="scope-public">建公共清单</el-checkbox>
        </div>
        <div class="scope-hint">
          「只有我」的出行不摆家人的槽位，家人也看不到它；关掉公共清单就没有公共分区（已有内容保留，打开就还在）。
        </div>
      </el-form-item>

      <el-form-item label="没有账号的成员（比如小孩、老人）">
        <div class="vm-list">
          <div v-for="(m, idx) in form.virtualMembers" :key="idx" class="vm-row">
            <el-input v-model="m.emoji" class="vm-emoji" maxlength="2" />
            <el-input v-model="m.name" class="vm-name" placeholder="称呼" maxlength="10" />
            <el-checkbox v-model="m.useBabyTemplate" class="vm-tpl">宝宝清单</el-checkbox>
            <span v-if="canEditMembers" class="vm-del" @click="form.virtualMembers.splice(idx, 1)">✕</span>
          </div>
          <div v-if="canEditMembers" class="vm-add-row">
            <el-button class="vm-add" text @click="addVirtual('baby')">+ 宝宝</el-button>
            <el-button class="vm-add" text @click="addVirtual('other')">+ 其他成员</el-button>
          </div>
          <div v-else class="vm-hint">只有出行创建者可以增删成员</div>
          <div v-if="!form.virtualMembers.length" class="vm-hint">
            家里没有没账号的成员就不用加，只留「我」也能用。
          </div>
        </div>
      </el-form-item>

      <div v-if="!isEdit" class="dlg-hint">
        建好后人人一份清单，都带默认分类与常用物品；共同的药品、食品等放在「公共」里。
      </div>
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
    virtualMembers: (trip.virtualMembers || []).map(v => ({ ...v, useBabyTemplate: !!v.useBabyTemplate }))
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
      template: p.virtualTemplates?.[v.id]
    }))
  }
}

const form = ref(emptyForm())

watch(() => props.visible, (val) => {
  if (!val) return
  if (props.trip) form.value = editFormOf(props.trip)
  else if (props.prefill) form.value = formFromPrefill(props.prefill)
  else form.value = emptyForm()
})

function addVirtual(kind = 'other') {
  if (kind === 'baby') {
    form.value.virtualMembers.push({ name: '宝宝', emoji: '👶', useBabyTemplate: true })
    return
  }
  form.value.virtualMembers.push({ name: '', emoji: '🧒', useBabyTemplate: false })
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

  const virtualMembers = collectVirtualMembers()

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
          virtualMembers: virtualMembers.map(({ template, ...rest }) => rest),
          memberScope: form.value.memberScope,
          withPublic: form.value.withPublic,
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
      withPublic: form.value.withPublic,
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
.vm-list {
  width: 100%;
}

.vm-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 6px;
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

.vm-add-row {
  display: flex;
  align-items: center;
  gap: 4px;
}

.vm-add {
  padding-left: 0;
  padding-right: 10px;
}

.scope-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.scope-public {
  font-size: 13px;
}

.scope-hint {
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.5;
  color: #94a3b8;
}

.vm-hint,
.dlg-hint {
  font-size: 12px;
  line-height: 1.6;
  color: #94a3b8;
}

.dlg-hint {
  margin-top: 2px;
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
  .tm-trip-dialog .vm-hint,
  .tm-trip-dialog .dlg-hint { color: #64748b; }
  .tm-trip-dialog .vm-del {
    color: #4a4a6a;
    &:hover { color: #f87171; }
  }
  .tm-trip-dialog .vm-add { color: #a78bfa; }
}
</style>
