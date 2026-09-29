<template>
  <el-dialog
    :model-value="visible"
    title="已有同名备忘"
    width="400px"
    destroy-on-close
    @close="$emit('cancel')"
  >
    <div class="dup-body">
      <p class="dup-text">
        云端已经有一份叫「{{ conflict?.title || '未命名行程' }}」的备忘。
      </p>
      <p class="dup-hint">
        可以覆盖它，或者改个名字再保存。
      </p>
    </div>
    <template #footer>
      <div class="dup-actions">
        <el-button @click="$emit('cancel')">取消</el-button>
        <el-button @click="$emit('rename')">去改名</el-button>
        <el-button type="primary" @click="$emit('overwrite')">覆盖</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
defineProps({
  visible: { type: Boolean, default: false },
  /** 云端同名那条：{ id, title, updatedAt } */
  conflict: { type: Object, default: null }
})

defineEmits(['cancel', 'rename', 'overwrite'])
</script>

<style lang="scss" scoped>
.dup-body {
  .dup-text {
    margin: 0 0 8px;
    font-size: 14px;
    color: var(--el-text-color-primary);
    line-height: 1.6;
    word-break: break-all;
  }

  .dup-hint {
    margin: 0;
    font-size: 13px;
    color: var(--el-text-color-secondary);
    line-height: 1.6;
  }
}

.dup-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>
