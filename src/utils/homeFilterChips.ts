import type { buildPropertyFilters, PropertyFilterDraft } from './propertyFilters'
import { PROPERTY_TYPE_LABEL, RENTAL_MODE_LABEL } from '@/api/property'

export interface HomeFilterChip {
  key: string
  label: string
  clear: Partial<PropertyFilterDraft>
}

function rangeLabel(min: number | undefined, max: number | undefined, unit: string) {
  return max === undefined ? `${min}${unit}以上` : `${min ?? 0}-${max}${unit}`
}

export function homeFilterChips(f: ReturnType<typeof buildPropertyFilters>) {
  const chips: HomeFilterChip[] = []
  const add = (key: string, label: string, clear: Partial<PropertyFilterDraft>) => {
    chips.push({ key, label, clear })
  }
  if (f.keyword)
    add('keyword', f.keyword, { keyword: '' })
  const area = [f.district, f.neighborhood].filter(Boolean).join('-')
  const metro = [f.metroLine, f.metroStation].filter(Boolean).join('-')
  const location = area || metro || f.city
  if (location)
    add('location', location, { city: '', district: '', neighborhood: '', metroLine: '', metroStation: '' })

  const priced = f.minPrice !== undefined || f.maxPrice !== undefined
  // 租赁方式与租金共用计价条件，删除最后一项时一起清除，避免留下隐形筛选。
  const clearRent = { priceType: 'all', priceUnit: 'all' } as const
  if (f.rentalMode)
    add('mode', RENTAL_MODE_LABEL[f.rentalMode], { rentalMode: 'all', ...(!priced && clearRent) })
  else if (f.priceType === 'rent' && !priced)
    add('rent', '出租', clearRent)
  if (f.priceType === 'sale')
    add('sale', '出售', { priceType: 'all' })
  if (f.propertyType)
    add('type', PROPERTY_TYPE_LABEL[f.propertyType], { propertyType: 'all' })
  if (f.roomCount)
    add('rooms', f.roomCount === 5 ? '5居+' : `${f.roomCount}居`, { roomCount: null })
  if (f.orientation)
    add('orientation', `朝${f.orientation}`, { orientation: '' })
  if (f.minArea !== undefined || f.maxArea !== undefined)
    add('area', rangeLabel(f.minArea, f.maxArea, '㎡'), { minArea: '', maxArea: '' })
  if (priced) {
    add('price', rangeLabel(f.minPrice, f.maxPrice, f.priceUnit === 'day' ? '元/天' : '元'), {
      minPrice: '', maxPrice: '', ...(!f.rentalMode && clearRent),
    })
  }
  if (f.floorLevel)
    add('floor', { low: '低楼层', middle: '中楼层', high: '高楼层' }[f.floorLevel], { floorLevel: '' })
  const highlights = f.highlights?.split(',') ?? []
  for (const feature of highlights)
    add(`highlight-${feature}`, feature, { highlights: highlights.filter(item => item !== feature) })
  if (f.availableWithinDays !== undefined)
    add('available', f.availableWithinDays ? `${f.availableWithinDays}天内入住` : '随时入住', { availableWithinDays: null })
  if (f.recommended)
    add('recommended', '房源推荐', { recommended: false })
  if (f.activityId)
    add('activity', '活动房源', { activityId: '' })
  return chips
}
