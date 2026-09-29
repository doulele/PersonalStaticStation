/**
 * 出行备忘 · 默认数据
 * ------------------------------------------------------------
 * 详情页（新建本机备忘）和列表页（新建云端备忘）都要用，所以从页面里抽出来。
 * 分类 id 保持历史值（c1~c9）不动 —— 老数据里的 items.categoryId 就是这些，
 * 重新生成会让人家已有的物品挂不上分类。
 */

export const DEFAULT_CATEGORIES = [
  // ---- 个人清单（我的清单 / 出行里各人的清单）----
  { id: 'c7', name: '证件', icon: '', sortOrder: 0, scope: 'personal', note: '' },
  { id: 'c5', name: '电子设备', icon: '', sortOrder: 1, scope: 'personal', note: '' },
  { id: 'c8', name: '日用品', icon: '', sortOrder: 2, scope: 'personal', note: '' },
  { id: 'c6', name: '衣物', icon: '', sortOrder: 3, scope: 'personal', note: '' },
  { id: 'c9', name: '其他', icon: '', sortOrder: 4, scope: 'personal', note: '' },
  // ---- 公共清单（全家共用的东西）----
  { id: 'c3', name: '药品', icon: '', sortOrder: 5, scope: 'public', note: '' },
  { id: 'c2', name: '食品', icon: '', sortOrder: 6, scope: 'public', note: '' },
  { id: 'c1', name: '露营野餐装备', icon: '', sortOrder: 7, scope: 'public', note: '' },
  { id: 'c4', name: '其他', icon: '', sortOrder: 8, scope: 'public', note: '' }
]

export const CATEGORY_PRESETS = {
  '电子设备': ['手机', '充电器', '充电宝', '耳机', '平板', '笔记本', '相机', '智能手表', '数据线', '自拍杆', '蓝牙音箱', '转换插头'],
  '衣物': ['内衣', '内裤', '袜子', 'T恤', '衬衫', '裤子', '外套', '连衣裙', '泳衣', '睡衣', '拖鞋', '运动鞋', '帽子', '太阳镜', '围巾'],
  '证件': ['身份证', '护照', '驾驶证', '银行卡', '现金', '机票/车票', '酒店预订单', '保险单', '学生证', '户口本', '签证'],
  '日用品': ['牙刷', '牙膏', '毛巾', '洗发水', '沐浴露', '防晒霜', '护肤品', '梳子', '剃须刀', '纸巾', '湿巾', '洗衣液', '衣架'],
  '药品': ['感冒药', '退烧药', '止痛药', '晕车药', '创可贴', '止泻药', '抗过敏药', '体温计', '驱蚊液', '口罩', '碘伏', '棉签'],
  '食品': ['矿泉水', '零食', '方便面', '面包', '水果', '茶叶/咖啡', '奶粉', '糖果', '饼干', '坚果'],
  '露营野餐装备': ['帐篷', '睡袋', '防潮垫', '充气床垫', '充气泵', '露营灯', '天幕', '地钉', '防风绳', '折叠椅', '折叠桌', '吊床', '营地车', '野餐垫', '野餐篮', '烧烤架', '木炭', '点火器', '卡式炉', '气罐', '锅具', '炊具套装', '刀具', '切菜板', '锡纸', '一次性餐具', '冰包', '水桶', '折叠水盆', '垃圾袋', '保鲜袋', '调味料', '风筝', '飞盘', '急救包'],
  '其他': ['雨伞', '背包', '颈枕', '眼罩', '耳塞', '书籍', '保温杯', '购物袋', '钥匙']
}

export const DEFAULT_MEMBERS = [
  { id: 'member_me_default', name: '我' },
  { id: 'member_baby_default', name: '宝宝', type: 'baby', age: '1岁半' }
]

export const BABY_PRESETS = {
  '食品': ['奶粉', '奶瓶', '保温壶(冲奶)', '奶瓶刷', '婴儿米粉', '辅食泥', '磨牙棒', '溶豆', '婴儿零食', '维生素D滴剂'],
  '日用品': ['纸尿裤', '拉拉裤', '婴儿湿巾', '棉柔巾', '隔尿垫', '口水巾', '围兜', '婴儿餐具(碗勺)', '安抚奶嘴', '婴儿沐浴露', '婴儿润肤乳', '护臀膏', '指甲剪', '便携尿壶'],
  '衣物': ['连体衣×2', 'T恤×2', '裤子×2', '外套/马甲', '袜子×3', '帽子', '小方巾×3', '睡袋/抱被', '婴儿毯'],
  '药品': ['退热贴', '婴儿退烧药', '耳温枪', '益生菌', '婴儿驱蚊液', '婴儿防晒霜', '碘伏棉签', '创可贴(婴儿)', '氧化锌软膏'],
  '其他': ['婴儿推车', '背带/腰凳', '小玩具×2', '绘本', '保温杯', '密封袋', '垃圾袋'],
  '证件': ['户口本', '出生证明', '疫苗本'],
  '电子设备': ['耳温枪', '辅食机(便携)']
}

// ==================== 宝宝（虚拟成员）的默认清单 ====================
/*
 * 宝宝没有账号，他的清单由全家共同打理，所以是一套独立于成人的分类体系
 * （喂养、日护这些跟大人的"证件/药品"不是一回事）。
 * 建出行时带上这份模板，宝宝的清单一建出来就是可用的，不用家长从零敲 41 项。
 */
export const BABY_CATEGORIES = [
  { id: 'bc_doc', name: '证件', icon: '📄', sortOrder: 0, scope: 'public', note: '' },
  { id: 'bc_feed', name: '喂养·零食', icon: '🍼', sortOrder: 1, scope: 'public', note: '' },
  { id: 'bc_care', name: '日护', icon: '🧴', sortOrder: 2, scope: 'public', note: '' },
  { id: 'bc_cloth', name: '衣物穿戴', icon: '👕', sortOrder: 3, scope: 'public', note: '' },
  { id: 'bc_toy', name: '玩具', icon: '🧸', sortOrder: 4, scope: 'public', note: '' },
  { id: 'bc_gear', name: '出行设备', icon: '🎒', sortOrder: 5, scope: 'public', note: '' }
]

export const BABY_ITEMS = {
  bc_feed: [
    '奶粉', '奶粉袋', '奶瓶', '奶瓶清洁剂', '刷子', '恒温壶', '恒温壶充电器',
    '水杯', '勺子', '餐椅', '钙', 'AD', '锌', '零食', '罩衣/围嘴', '碗筷勺'
  ],
  bc_care: [
    '尿不湿', '湿巾', '护臀膏', '云柔巾', '棉柔巾', '纱布浴巾',
    '抚触油', '纽强', '擦脸毛巾', '牙刷', '牙膏'
  ],
  bc_cloth: ['帽子', '袜子', '鞋子', '拖鞋', '长袖', '短袖', '外套', '裤子'],
  bc_toy: ['钢铁侠玩具', '大巴车', '磁力片', '书', '警车', '方向盘'],
  bc_doc: ['身份证', '人口信息申报'],
  bc_gear: ['腰凳', '滑板车']
}

/**
 * 生成宝宝清单的初始数据（分类 + 物品）
 * 物品 id 用固定前缀，重建模板不会跟已有数据串号。
 */
export function createBabyMemoTemplate() {
  const items = []
  for (const cat of BABY_CATEGORIES) {
    const names = BABY_ITEMS[cat.id] || []
    names.forEach((name, idx) => {
      items.push({
        id: `item_baby_${cat.id}_${idx}`,
        name,
        categoryId: cat.id,
        quantity: 1,
        checked: false,
        icon: '',
        note: '',
        assigneeId: null,
        sortOrder: items.length
      })
    })
  }
  return {
    categories: JSON.parse(JSON.stringify(BABY_CATEGORIES)),
    items
  }
}

// ==================== 成人的默认清单 ====================
/*
 * 分类按 scope 分成两拨：personal 进"我的清单"，public 进"公共清单"。
 * （证件/衣物/日用品/电子设备是各自要带的；药品/食品/露营装备是全家共用的。）
 *
 * 默认物品只挑每个分类里最常用的几样，不把 CATEGORY_PRESETS 全铺上去 —— 那是"推荐添加"
 * 用的候选池（十几项），全铺进清单会立刻变成一屏噪音。用户要的是"一建出来就有东西可勾"。
 */
export const ADULT_ITEMS = {
  // 个人（键是分类 id，顺序跟 DEFAULT_CATEGORIES 对齐，方便对照）
  c7: ['身份证'],
  c5: ['手机', '充电器', '充电宝', '电脑'],
  c8: ['牙刷', '牙膏', '毛巾', '洗澡巾', '爽肤水'],
  // 「短袖」在原始清单里写了两遍，这里只留一次
  c6: ['内衣', '袜子', '外套', '短袖', '长袖', '裤子', '短裤'],
  c9: ['雨伞', '纸巾'],
  // 公共
  c3: ['感冒药', '退烧药', '创可贴', '晕车药'],
  c2: ['矿泉水', '零食', '咖啡', '红牛', '方便面', '面包', '水果'],
  c1: ['露营车', '天幕', '餐桌', '折叠椅', '野餐垫', '吊床'],
  c4: ['保温杯', '床上四件套']
}

/**
 * 生成一份默认清单（分类 + 默认物品）
 * @param {'personal'|'public'} scope 个人清单还是公共清单
 */
export function createDefaultMemoTemplate(scope = 'personal') {
  const categories = JSON.parse(
    JSON.stringify(DEFAULT_CATEGORIES.filter(c => (c.scope || 'personal') === scope))
  )
  const items = []
  for (const cat of categories) {
    for (const name of ADULT_ITEMS[cat.id] || []) {
      items.push({
        id: `item_def_${cat.id}_${items.length}`,
        name,
        categoryId: cat.id,
        quantity: 1,
        checked: false,
        icon: '',
        note: '',
        assigneeId: null,
        sortOrder: items.length
      })
    }
  }
  return { categories, items }
}

/** 一份空的备忘（不给 id，云端/本机各自按需补） */
export function createEmptyMemo() {
  return {
    title: '',
    destination: '',
    tripDate: '',
    members: DEFAULT_MEMBERS.map(m => ({ ...m })),
    categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)),
    items: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  }
}
