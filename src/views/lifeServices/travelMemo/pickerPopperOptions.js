/**
 * 弹窗里的日期选择器：把浮层边界钉在 viewport 上
 * ------------------------------------------------------------
 * Element Plus 默认让 preventOverflow 以 clippingParents 为边界。弹窗打开时
 * body 是锁着滚动的，而 body 的盒子往往比窗口更高，于是"还能放下"的判断按 body 算，
 * 面板底部就跑到窗口外边去了 —— 此时页面不能滚，那几行永远够不着。
 *
 * 把边界换成 viewport 之后，面板会自动上移或上翻，保证整块可见。
 * 用于所有放在 el-dialog 里的 el-date-picker。
 */
export const PICKER_POPPER_OPTIONS = {
  modifiers: [
    {
      name: 'preventOverflow',
      options: { boundary: 'viewport', rootBoundary: 'viewport', padding: 8 }
    }
  ]
}
