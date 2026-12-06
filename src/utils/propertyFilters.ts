import type { PriceType, PropertyFloorLevel, PropertySort, PropertyType, RentalMode } from '@/api/property'

export const PROPERTY_ORIENTATIONS = ['东', '南', '西', '北', '南北', '东南', '西南', '东北', '西北']
export const PROPERTY_HIGHLIGHTS = ['近地铁', '拎包入住', '允许养宠', '独立卫浴', '带阳台', '家具齐全', '地暖', '有车位']

export interface PropertyFilterDraft {
  keyword: string
  city: string
  district: string
  neighborhood: string
  metroLine: string
  metroStation: string
  propertyType: 'all' | PropertyType
  priceType: 'all' | PriceType
  rentalMode: 'all' | RentalMode
  minPrice: string
  maxPrice: string
  roomCount: number | null
  minArea: string
  maxArea: string
  orientation: string
  floorLevel: '' | PropertyFloorLevel
  highlights: string[]
  availableWithinDays: number | null
  sort: PropertySort
  priceUnit: 'all' | 'month' | 'day'
  recommended: boolean
  activityId: string
}

export function defaultPropertyFilters(): PropertyFilterDraft {
  return {
    keyword: '',
    city: '',
    district: '',
    neighborhood: '',
    metroLine: '',
    metroStation: '',
    propertyType: 'all',
    priceType: 'all',
    rentalMode: 'all',
    minPrice: '',
    maxPrice: '',
    roomCount: null,
    minArea: '',
    maxArea: '',
    orientation: '',
    floorLevel: '',
    highlights: [],
    availableWithinDays: null,
    sort: 'newest',
    priceUnit: 'all',
    recommended: false,
    activityId: '',
  }
}

function optionalText(value: string, label: string, maxLength = 50) {
  const text = value.trim()
  if (text.length > maxLength)
    throw new Error(`${label}最多${maxLength}个字`)
  return text || undefined
}

function parseDecimal(value: string, field: '价格' | '面积'): number | undefined {
  const text = value.trim()
  if (!text)
    return undefined
  if (field === '面积' && !/^\d{1,6}(?:\.\d{1,2})?$/.test(text))
    throw new Error('面积应在0至999999.99之间，最多两位小数')
  if (field === '价格' && !/^\d{1,10}(?:\.\d{1,2})?$/.test(text))
    throw new Error('价格应为非负金额，最多两位小数')
  return Number(text)
}

export function buildPropertyFilters(draft: PropertyFilterDraft) {
  const minPrice = parseDecimal(draft.minPrice, '价格')
  const maxPrice = parseDecimal(draft.maxPrice, '价格')
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice)
    throw new Error('最低价格不能高于最高价格')
  const minArea = parseDecimal(draft.minArea, '面积')
  const maxArea = parseDecimal(draft.maxArea, '面积')
  if (minArea !== undefined && maxArea !== undefined && minArea > maxArea)
    throw new Error('最小面积不能大于最大面积')
  if (draft.roomCount !== null && ![1, 2, 3, 4, 5].includes(draft.roomCount))
    throw new Error('请选择有效的居室数量')
  if (draft.availableWithinDays !== null && ![0, 10, 30, 60].includes(draft.availableWithinDays))
    throw new Error('请选择有效的入住时间')
  const orientation = draft.orientation.trim()
  if (orientation && !PROPERTY_ORIENTATIONS.includes(orientation))
    throw new Error('请选择有效的朝向')
  if (draft.floorLevel && !['low', 'middle', 'high'].includes(draft.floorLevel))
    throw new Error('请选择有效的楼层')
  const highlights = [...new Set(draft.highlights.map(item => item.trim()).filter(Boolean))]
  if (highlights.some(item => !PROPERTY_HIGHLIGHTS.includes(item)))
    throw new Error('请选择有效的房源亮点')

  return {
    keyword: optionalText(draft.keyword, '关键词', 64),
    city: optionalText(draft.city, '城市'),
    district: optionalText(draft.district, '区域'),
    neighborhood: optionalText(draft.neighborhood, '板块'),
    metroLine: optionalText(draft.metroLine, '地铁线路'),
    metroStation: optionalText(draft.metroStation, '地铁站点'),
    propertyType: draft.propertyType === 'all' ? undefined : draft.propertyType,
    priceType: draft.priceType === 'all' ? undefined : draft.priceType,
    rentalMode: draft.priceType === 'rent' && draft.rentalMode !== 'all' ? draft.rentalMode : undefined,
    priceUnit: draft.priceType === 'rent' && draft.priceUnit !== 'all' ? draft.priceUnit : undefined,
    recommended: draft.recommended || undefined,
    activityId: draft.activityId || undefined,
    minPrice,
    maxPrice,
    roomCount: draft.roomCount ?? undefined,
    minArea,
    maxArea,
    orientation: orientation || undefined,
    floorLevel: draft.floorLevel || undefined,
    highlights: highlights.join(',') || undefined,
    availableWithinDays: draft.availableWithinDays ?? undefined,
    sort: draft.sort,
  }
}
