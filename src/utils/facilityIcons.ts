// 同时用于详情页匹配与 UnoCSS 构建，动态类名也要打进小程序样式。
const aliases: Record<string, string[]> = {
  metro: ['近地铁', '地铁', '地铁房', '地铁站', '靠近地铁'],
  bus: ['近公交', '公交', '公交站'],
  parking: ['有车位', '车位', '停车位', '停车场', '可停车', '可租车位', '免费停车'],
  luggage: ['拎包入住'],
  pet: ['允许养宠', '可养宠物', '可养宠', '宠物友好'],
  bath: ['独立卫浴', '独立卫生间', '独卫', '卫生间', '浴室'],
  balcony: ['带阳台', '阳台', '独立阳台'],
  furniture: ['家具齐全', '家具家电齐全', '家具'],
  heating: ['地暖', '暖气', '供暖', '集中供暖'],
  washer: ['洗衣机', '滚筒洗衣机'],
  ac: ['空调', '中央空调'],
  fridge: ['冰箱', '电冰箱'],
  heater: ['热水器', '电热水器', '燃气热水器'],
  tv: ['电视', '电视机'],
  microwave: ['微波炉'],
  stove: ['燃气灶', '煤气灶', '天然气', '燃气'],
  wifi: ['wifi', 'wi-fi', '宽带', '网络', '无线网络', '无线网'],
  elevator: ['电梯', '有电梯'],
  bed: ['床', '双人床', '单人床', '大床'],
  wardrobe: ['衣柜', '衣橱'],
  sofa: ['沙发'],
  desk: ['书桌', '办公桌', '桌椅'],
}

const icons = new Map<string, string>()
for (const [name, labels] of Object.entries(aliases)) {
  for (const label of labels)
    icons.set(label, `i-my-icons-facility-${name}`)
}

export const facilityIconClasses = [...new Set(icons.values())]

export function facilityIcon(label: string) {
  return icons.get(label.trim().toLowerCase()) ?? 'i-carbon-checkmark'
}
