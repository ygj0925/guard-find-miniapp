/**
 * 房源接口(guard-find-backend /miniapp/property)。
 */
import { http } from '@/http/http'

export type PropertyStatus = 1 | 2 | 3
export type PropertyType = 'house' | 'apartment' | 'villa' | 'shop'
export type PriceType = 'rent' | 'sale'
export type RentalMode = 'whole' | 'shared' | 'room' | 'short'
export type PriceUnit = 'month' | 'day'
export type PropertySort = 'newest' | 'priceAsc' | 'priceDesc' | 'areaAsc' | 'areaDesc'
export type PropertyFloorLevel = 'low' | 'middle' | 'high'

export const RENTAL_MODE_LABEL: Record<RentalMode, string> = {
  whole: '整租',
  shared: '合租',
  room: '单间',
  short: '民宿短租',
}

export function propertyPriceSuffix(item: Pick<Property, 'priceType' | 'priceUnit'>) {
  return item.priceType === 'rent' ? (item.priceUnit === 'day' ? '/天' : '/月') : '元'
}

export interface Property {
  id: string | number
  userId?: string | number | null
  ownerNickname: string | null
  ownerAvatar: string | null
  ownerIsManager: boolean | null
  title: string
  description: string | null
  propertyType: PropertyType
  layout: string | null
  areaSqm: number | null
  floorInfo: string | null
  orientation: string | null
  decoration: string | null
  price: number
  priceType: PriceType
  priceUnit: PriceUnit | null
  recommended: boolean
  community: string | null
  availableFrom: string | null
  rentalMode: RentalMode | null
  address: string
  publicLatitude?: number | null
  publicLongitude?: number | null
  locationLabel?: string | null
  regionCode?: string | null
  district: string | null
  city: string | null
  facilities: string[]
  contactName: string | null
  contactPhone: string | null
  status: PropertyStatus
  viewCount: number
  isFavorited?: boolean | null
  images: string[]
  createTime?: string
}

export interface PageResult<T> {
  total: number
  list: T[]
}

export const PROPERTY_TYPE_LABEL: Record<string, string> = {
  house: '住宅',
  apartment: '公寓',
  villa: '别墅',
  shop: '商铺',
}

/** 房源广场:已上架房源 */
export function fetchProperties(params: {
  page: number
  size: number
  city?: string
  district?: string
  neighborhood?: string
  metroLine?: string
  metroStation?: string
  propertyType?: string
  priceType?: string
  rentalMode?: string
  priceUnit?: PriceUnit
  recommended?: boolean
  activityId?: string
  keyword?: string
  minPrice?: number
  maxPrice?: number
  roomCount?: number
  minArea?: number
  maxArea?: number
  orientation?: string
  floorLevel?: PropertyFloorLevel
  highlights?: string
  availableWithinDays?: number
  sort?: PropertySort
}) {
  return http.get<PageResult<Property>>('/miniapp/property/list', params)
}

/** 房源详情(浏览计数自增,登录用户回填 isFavorited 并记录足迹) */
export function fetchPropertyDetail(id: string | number, anonymous = false) {
  return http.get<Property>(`/miniapp/property/${id}`, undefined, undefined, { skipAuth: anonymous })
}

export type PropertyInput = Pick<
  Property,
  | 'title'
  | 'description'
  | 'propertyType'
  | 'layout'
  | 'areaSqm'
  | 'floorInfo'
  | 'orientation'
  | 'decoration'
  | 'price'
  | 'priceType'
  | 'priceUnit'
  | 'community'
  | 'availableFrom'
  | 'rentalMode'
  | 'address'
  | 'publicLatitude'
  | 'publicLongitude'
  | 'locationLabel'
  | 'regionCode'
  | 'district'
  | 'city'
  | 'facilities'
  | 'contactName'
  | 'contactPhone'
  | 'status'
  | 'images'
>
export function saveProperty(id: string, data: PropertyInput) {
  return id
    ? http.put<void>(`/miniapp/property/${id}`, data)
    : http.post<string>('/miniapp/property', data)
}
export function fetchPersonalProperties(
  kind: 'mine' | 'favorites' | 'history',
  page: number,
) {
  return http.get<PageResult<Property>>(`/miniapp/property/${kind}`, {
    page,
    size: 10,
  })
}
export function toggleFavorite(id: Property['id']) {
  return http.post<{ favorited: boolean }>(`/miniapp/property/${id}/favorite`)
}
export function deleteProperty(id: Property['id']) {
  return http.delete<void>(`/miniapp/property/${id}`)
}
export function changePropertyStatus(
  id: Property['id'],
  status: PropertyStatus,
) {
  return http.post<void>(`/miniapp/property/${id}/status`, undefined, {
    status,
  })
}
export interface BookingInput {
  bookingTime: string
  contactName: string
  contactPhone: string
  remark: string
}
export interface Booking extends BookingInput {
  id: string | number
  propertyId: string | number
  propertyTitle: string
  userId: string | number
  ownerId?: string | number | null
  status: number
}
export function createBooking(id: Property['id'], data: BookingInput) {
  return http.post<string>(`/miniapp/property/${id}/booking`, data)
}
export function fetchBookings(role: 'guest' | 'owner', page: number) {
  return http.get<PageResult<Booking>>('/miniapp/property/operations/bookings', {
    role,
    page,
    size: 10,
  })
}
export function changeBookingStatus(id: Booking['id'], status: number) {
  return http.post<void>(`/miniapp/property/booking/${id}/status`, undefined, {
    status,
  })
}

/** 行政区划节点(省 → 市 → 区县,国标编码) */
export interface RegionNode {
  code: number
  name: string
  children: RegionNode[]
}

/** 民政部官方版本的县级以上区划树（直辖市直接下挂区县）。 */
export function fetchRegionTree() {
  return http.get<RegionNode[]>('/miniapp/region/tree')
}
