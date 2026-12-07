<script setup lang="ts">
import type { Property } from '@/api/property'
import type { Reception } from '@/api/operations'
import { availabilityLabels, fetchReception, startConsult } from '@/api/operations'
import type { HttpError } from '@/http/types'
import {
  fetchPropertyDetail,
  PROPERTY_TYPE_LABEL,
  propertyPriceSuffix,
  RENTAL_MODE_LABEL,
  toggleFavorite,
} from '@/api/property'
import { useTokenStore } from '@/store/token'
import { facilityIcon } from '@/utils/facilityIcons'
import { dialPublicPhone } from '@/utils/dialPublicPhone'
import { toLoginPage } from '@/utils/toLoginPage'
import WeChatPageHeader from '@/components/WeChatPageHeader.vue'

definePage({
  style: {
    navigationStyle: 'custom',
    navigationBarTitleText: '房源详情',
    backgroundColor: '#F7F8FA',
  },
})

const id = ref('')
const reception = ref<Reception | null>(null)
const property = ref<Property | null>(null)
const showReception = computed(() => {
  const info = reception.value
  return !!info && (info.availability !== 'ACTIVE' || !!info.meetingPoint?.trim() || !!info.instructions?.trim())
})
const hasPublicLocation = computed(() => property.value?.publicLatitude != null && property.value.publicLongitude != null)
const hasMeetingLocation = computed(() => reception.value?.latitude != null && reception.value.longitude != null)
const showLocationButton = computed(() => hasPublicLocation.value || (!showReception.value && hasMeetingLocation.value))
const loading = ref(true)
const loadError = ref('')
const missing = ref(false)
const favoriting = ref(false)
const chatting = ref(false)
const imageIndex = ref(0)
const loadedImages = ref<string[]>([])
const failedImages = ref<string[]>([])
const images = computed(() => (property.value?.images || []).filter(src => src?.trim()))
const highlights = computed(() => {
  const item = property.value
  if (!item)
    return []
  return [
    { label: '户型', value: item.layout },
    { label: '建筑面积', value: item.areaSqm == null ? null : `${item.areaSqm}㎡` },
    { label: '朝向', value: item.orientation },
  ].filter(field => field.value)
})
const metadata = computed(() => {
  const item = property.value
  if (!item)
    return []
  return [
    { label: '房源类型', value: PROPERTY_TYPE_LABEL[item.propertyType] },
    { label: '交易方式', value: item.priceType === 'rent' ? '出租' : item.priceType === 'sale' ? '出售' : null },
    { label: '租赁方式', value: item.priceType === 'rent' && item.rentalMode ? RENTAL_MODE_LABEL[item.rentalMode] : null },
    { label: '楼层', value: item.floorInfo ? (/^\d+$/.test(item.floorInfo) ? `${item.floorInfo}层` : item.floorInfo) : null },
    { label: '装修', value: item.decoration },
    { label: '可入住日期', value: item.availableFrom ? String(item.availableFrom).slice(0, 10) : null },
  ].filter(field => field.value)
})
const locationSummary = computed(() => [
  property.value?.city,
  property.value?.district,
  property.value?.community,
].filter(Boolean).join(' · '))
const facilities = computed(() => [...new Set(property.value?.facilities?.map(item => item?.trim()).filter(Boolean))]
  .map(label => ({ label, icon: facilityIcon(label) })))
let requestVersion = 0

onLoad((query) => {
  id.value = String(query?.id ?? '')
  void load()
})
onUnload(() => {
  requestVersion++
})

function shareTitle() {
  const item = property.value
  if (!item)
    return import.meta.env.VITE_APP_TITLE
  const price = item.price == null ? '' : ` ¥${item.price}${propertyPriceSuffix(item)}`
  return `${item.title}${price}`
}
onShareAppMessage(() => ({
  title: shareTitle(),
  path: `/pages/property/detail?id=${encodeURIComponent(id.value)}`,
  imageUrl: images.value[0],
}))
onShareTimeline(() => ({
  title: shareTitle(),
  query: `id=${encodeURIComponent(id.value)}`,
  imageUrl: images.value[0],
}))

async function load() {
  const version = ++requestVersion
  loading.value = true
  loadError.value = ''
  missing.value = false
  property.value = null
  reception.value = null
  imageIndex.value = 0
  loadedImages.value = []
  failedImages.value = []
  if (!id.value) {
    loadError.value = '缺少房源信息，请返回房源列表重新选择。'
    loading.value = false
    return
  }
  try {
    const data = await fetchPropertyDetail(id.value, !useTokenStore().updateNowTime().hasLogin)
    if (version !== requestVersion)
      return
    property.value = data || null
    missing.value = !data
    if (data) {
      try {
        const extra = await fetchReception(String(data.id))
        if (version === requestVersion)
          reception.value = extra
      }
      catch {
        if (version === requestVersion)
          reception.value = null
      }
    }
  }
  catch (error: unknown) {
    if (version !== requestVersion)
      return
    const failure = error && typeof error === 'object' ? error as Partial<HttpError<unknown>> : undefined
    missing.value = failure?.statusCode === 404
      || (failure?.type === 'business' && ['房源不存在', '房源不存在或未上架'].includes(failure.message || ''))
    if (!missing.value)
      loadError.value = failure?.message || '网络或服务暂时不可用，请重试。'
  }
  finally {
    if (version === requestVersion)
      loading.value = false
  }
}

function imageLoaded(src: string) {
  if (!loadedImages.value.includes(src))
    loadedImages.value.push(src)
}
function imageFailed(src: string) {
  if (!failedImages.value.includes(src))
    failedImages.value.push(src)
}
function retryImage(src: string) {
  loadedImages.value = loadedImages.value.filter(item => item !== src)
  failedImages.value = failedImages.value.filter(item => item !== src)
}
function previewImage(src: string) {
  const urls = images.value.filter(item => !failedImages.value.includes(item))
  if (urls.includes(src))
    uni.previewImage({ urls, current: src })
}
function requireLogin() {
  if (useTokenStore().updateNowTime().hasLogin)
    return true
  toLoginPage()
  return false
}
async function favorite() {
  if (!requireLogin() || !property.value || favoriting.value)
    return
  const item = property.value
  favoriting.value = true
  try {
    item.isFavorited = (await toggleFavorite(item.id)).favorited
  }
  catch {
    uni.showToast({ title: '收藏操作失败，请重试', icon: 'none' })
  }
  finally {
    favoriting.value = false
  }
}
function book() {
  if (reception.value && reception.value.availability !== 'ACTIVE') {
    uni.showToast({ title: '该房源暂不接待新的预约', icon: 'none' })
    return
  }
  if (property.value && requireLogin())
    uni.navigateTo({ url: `/pages/property/booking-form?propertyId=${encodeURIComponent(String(property.value.id))}` })
}
function callOwner() {
  if (dialPublicPhone(property.value?.contactPhone))
    return
  uni.showModal({
    title: '房源暂未留电话',
    content: '可前往客服中心查看公寓咨询电话和服务时间。',
    confirmText: '查看客服',
    success: ({ confirm }) => {
      if (confirm)
        uni.navigateTo({ url: '/pages/message/support' })
    },
  })
}
async function openConsultation() {
  if (chatting.value || !property.value || !requireLogin())
    return
  const item = property.value
  chatting.value = true
  const version = requestVersion
  const accessToken = useTokenStore().validToken
  try {
    const target = await startConsult(String(item.id))
    if (version !== requestVersion || accessToken !== useTokenStore().validToken || !requireLogin())
      return
    if (target?.support === true) {
      uni.navigateTo({ url: '/pages/message/chat?mode=support' })
      return
    }
    if (target?.support !== false || !/^[1-9]\d*$/.test(target.peerId))
      throw new Error('无效的咨询联系人')
    const name = encodeURIComponent(target.peerName || '房源联系人')
    uni.navigateTo({
      url: `/pages/message/chat?peerId=${target.peerId}&peerName=${name}`,
    })
  }
  catch {
    if (version === requestVersion && accessToken === useTokenStore().validToken)
      uni.showToast({ title: '咨询暂不可用，请重试', icon: 'none' })
  }
  finally {
    chatting.value = false
  }
}
function navigateToProperty() {
  const meta = hasPublicLocation.value && property.value ? { latitude: property.value.publicLatitude, longitude: property.value.publicLongitude, meetingPoint: property.value.locationLabel } : reception.value
  if (meta?.latitude == null || meta.longitude == null) {
    uni.showToast({ title: '位置暂未配置，请联系管家确认集合地点', icon: 'none' })
    return
  }
  uni.openLocation({ latitude: Number(meta.latitude), longitude: Number(meta.longitude), name: property.value?.title || '看房地点', address: meta.meetingPoint || '', fail: () => uni.showToast({ title: '导航打开失败，请使用集合地点与管家确认', icon: 'none' }) })
}
function returnToProperties() {
  uni.switchTab({ url: '/pages/index/index' })
}
</script>

<template>
  <view class="detail-page app-page">
    <WeChatPageHeader art="building" title="房源详情" />
    <view class="app-content pt-2">
      <view v-if="property && reception && showReception" class="app-panel mb-4 p-5">
        <text class="block font-bold">{{ availabilityLabels[reception.availability] }} · {{ reception.managerName || '公寓管家接待' }}</text>
        <text v-if="reception.availability !== 'ACTIVE' && reception.reason" class="mt-2 block text-app-muted">{{ reception.reason }}</text>
        <text v-if="reception.availability !== 'ACTIVE' && reception.reopenDate" class="mt-2 block text-sm">预计重新开放：{{ reception.reopenDate }}</text>
        <text v-if="reception.meetingPoint?.trim()" class="mt-3 block">集合地点：{{ reception.meetingPoint }}</text>
        <text v-if="reception.instructions?.trim()" class="mt-2 block whitespace-pre-wrap">{{ reception.instructions }}</text>
        <button v-if="!hasPublicLocation && hasMeetingLocation" class="app-secondary-button mt-4" @tap="navigateToProperty">
          地图导航 / 到访指引
        </button>
      </view>
      <view v-if="loading" class="min-h-90 app-state gap-3 py-16">
        <view class="i-carbon-circle-dash h-8 w-8 animate-spin text-brand-blue" />
        <text class="text-base text-app-ink font-semibold">正在加载房源</text>
        <text class="text-sm text-app-muted">请稍候，真实房源信息即将呈现</text>
      </view>
      <view v-else-if="loadError" class="min-h-90 app-state gap-3 py-16">
        <view class="i-carbon-warning-alt h-9 w-9 text-app-warning" />
        <text class="text-base text-app-ink font-semibold">房源加载失败</text>
        <text class="text-center text-sm text-app-muted leading-6">{{ loadError }}</text>
        <button class="app-secondary-button mt-3 max-w-60 w-full" @tap="load">
          重新加载
        </button>
        <button class="app-tap min-h-11 px-4 text-sm text-brand-blue" @tap="returnToProperties">
          返回房源列表
        </button>
      </view>
      <view v-else-if="missing" class="min-h-90 app-state gap-3 py-16">
        <view class="i-carbon-home h-9 w-9 text-app-muted" />
        <text class="text-base text-app-ink font-semibold">房源不存在或已下架</text>
        <text class="text-sm text-app-muted">可重新加载，或返回列表查看其他房源</text>
        <button class="app-secondary-button mt-3 max-w-60 w-full" @tap="load">
          重新加载
        </button>
        <button class="app-tap min-h-11 px-4 text-sm text-brand-blue" @tap="returnToProperties">
          返回房源列表
        </button>
      </view>
      <template v-else-if="property">
        <view class="detail-media relative bg-app-soft">
          <swiper
            v-if="images.length"
            class="h-full w-full"
            circular
            @change="imageIndex = $event.detail.current"
          >
            <swiper-item v-for="(src, index) in images" :key="`${index}-${src}`">
              <view class="relative h-full w-full">
                <image
                  v-if="!failedImages.includes(src)"
                  :src="src"
                  mode="aspectFill"
                  class="h-full w-full"
                  @tap="previewImage(src)"
                  @load="imageLoaded(src)"
                  @error="imageFailed(src)"
                />
                <view
                  v-if="!loadedImages.includes(src) || failedImages.includes(src)"
                  class="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-app-soft text-app-muted"
                >
                  <view class="i-carbon-image h-10 w-10" />
                  <text class="text-sm">{{ failedImages.includes(src) ? '图片加载失败' : '图片加载中' }}</text>
                  <button
                    v-if="failedImages.includes(src)"
                    class="app-tap min-h-11 px-5 text-sm text-brand-blue"
                    @tap.stop="retryImage(src)"
                  >
                    重新加载图片
                  </button>
                </view>
              </view>
            </swiper-item>
          </swiper>
          <view v-else class="h-full flex flex-col items-center justify-center gap-3 text-app-muted">
            <view class="i-carbon-image h-10 w-10" />
            <text class="text-sm">暂无房源图片</text>
          </view>
          <view v-if="images.length" class="absolute bottom-4 right-4 rounded-full bg-black/55 px-3 py-1 text-xs text-white">
            {{ imageIndex + 1 }} / {{ images.length }}
          </view>
        </view>

        <view class="app-panel mt-4 p-4">
          <view class="flex flex-wrap items-center gap-2">
            <text v-if="property.title" class="min-w-0 flex-1 break-words text-22px text-app-ink font-bold leading-8">{{ property.title }}</text>
            <view v-if="property.ownerIsManager === true" class="flex shrink-0 items-center gap-1 rounded-md bg-app-soft px-2 py-1 text-xs text-brand-blue">
              <view class="i-carbon-security h-4 w-4" />
              <text>认证管家</text>
            </view>
          </view>
          <view v-if="property.price != null" class="mt-2 flex items-baseline gap-1 text-brand-blue">
            <text class="text-28px font-bold">¥{{ property.price }}</text>
            <text class="text-sm">{{ propertyPriceSuffix(property) }}</text>
          </view>
          <view v-if="highlights.length" class="grid grid-cols-3 mt-4 gap-3 border-0 border-t border-app-border border-solid pt-4 text-center">
            <view v-for="field in highlights" :key="field.label" class="min-w-0">
              <text class="block break-words text-base text-app-ink font-semibold">{{ field.value }}</text>
              <text class="mt-1 block text-xs text-app-muted">{{ field.label }}</text>
            </view>
          </view>
        </view>

        <view v-if="metadata.length" class="app-panel mt-3 p-4">
          <text class="app-section-title">房源信息</text>
          <view class="grid grid-cols-2 mt-4 gap-x-4 gap-y-4">
            <view v-for="field in metadata" :key="field.label" class="min-w-0">
              <text class="block text-xs text-app-muted">{{ field.label }}</text>
              <text class="mt-1 block break-words text-sm text-app-ink-soft">{{ field.value }}</text>
            </view>
          </view>
        </view>

        <view v-if="locationSummary || property.address || showLocationButton" class="app-panel mt-3 p-4">
          <view class="flex items-center gap-2">
            <view class="i-carbon-location h-5 w-5 text-app-ink" />
            <text class="app-section-title">位置</text>
          </view>
          <text v-if="locationSummary" class="mt-3 block break-words text-sm text-app-ink-soft leading-6">{{ locationSummary }}</text>
          <text v-if="property.address" class="mt-1 block break-words text-sm text-app-muted leading-6">{{ property.address }}</text>
          <text v-if="property.locationLabel" class="mt-2 block text-sm text-app-muted">公开位置：{{ property.locationLabel }}</text>
          <button v-if="showLocationButton" class="app-secondary-button mt-3" @tap="navigateToProperty">
            {{ hasPublicLocation ? '导航到公开位置' : '地图导航 / 到访指引' }}
          </button>
        </view>

        <view v-if="facilities.length" class="app-panel mt-3 p-4">
          <view class="flex items-center gap-2">
            <view class="i-carbon-cube h-5 w-5 text-app-ink" />
            <text class="app-section-title">配套设施</text>
          </view>
          <view class="mt-3 flex flex-wrap gap-2">
            <view v-for="item in facilities" :key="item.label" class="box-border max-w-full min-w-0 flex items-center gap-1.5 rounded-lg bg-app-soft px-3 py-2">
              <view aria-hidden="true" class="h-5 w-5 shrink-0 text-brand-blue" :class="item.icon" />
              <text class="min-w-0 break-all text-sm text-app-ink-soft">{{ item.label }}</text>
            </view>
          </view>
        </view>

        <view v-if="property.description" class="app-panel mt-3 p-4">
          <view class="flex items-center gap-2">
            <view class="i-carbon-document h-5 w-5 text-app-ink" />
            <text class="app-section-title">房源介绍</text>
          </view>
          <text class="mt-3 block whitespace-pre-wrap break-words text-sm text-app-ink-soft leading-7">{{ property.description }}</text>
        </view>

        <view class="app-panel mt-3 p-4">
          <view class="flex items-center gap-2">
            <view class="i-carbon-user h-5 w-5 text-app-ink" />
            <text class="app-section-title">房源联系人</text>
          </view>
          <text v-if="property.contactName || property.ownerNickname" class="mt-3 block break-words text-sm text-app-ink-soft">{{ property.contactName || property.ownerNickname }}</text>
          <text v-if="property.contactPhone?.trim()" class="mt-2 block break-all text-sm text-app-ink-soft">{{ property.contactPhone }}</text>
          <text v-else class="mt-3 block text-sm text-app-muted leading-6">暂未填写电话，可前往客服中心咨询。</text>
        </view>

        <view class="detail-action-bar fixed inset-x-0 bottom-0 z-20 border-0 border-t border-app-border border-solid bg-white">
          <view class="detail-actions app-content">
            <button
              class="app-tap flex flex-col items-center justify-center gap-1 text-app-ink-soft"
              :class="property.isFavorited ? 'text-brand-blue' : ''"
              :disabled="favoriting"
              :aria-label="property.isFavorited ? '取消收藏' : '收藏房源'"
              @tap="favorite"
            >
              <view class="i-carbon-star h-6 w-6" />
              <text class="text-xs">{{ property.isFavorited ? '已收藏' : '收藏' }}</text>
            </button>
            <button class="app-tap flex flex-col items-center justify-center gap-1 text-app-ink-soft" aria-label="拨打联系电话" @tap="callOwner">
              <view class="i-carbon-phone h-6 w-6" />
              <text class="text-xs">电话</text>
            </button>
            <button class="app-secondary-button" :disabled="chatting" :loading="chatting" @tap="openConsultation">
              在线咨询
            </button>
            <button class="app-primary-button" @tap="book">
              预约看房
            </button>
          </view>
        </view>
      </template>
    </view>
  </view>
</template>

<style scoped>
.detail-page {
  padding-bottom: calc(88px + env(safe-area-inset-bottom));
  background: radial-gradient(circle at 88% 0, rgba(169, 194, 255, 0.5), transparent 32%), #f5f7ff;
}

.detail-media {
  height: 300px;
  margin: 0 -16px;
  overflow: hidden;
  border-radius: 0 0 28px 28px;
  background: #e7edff;
}

.detail-action-bar {
  padding-bottom: env(safe-area-inset-bottom);
}

.detail-actions {
  display: grid;
  grid-template-columns: 44px 44px minmax(0, 1fr) minmax(0, 1.15fr);
  gap: 8px;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  max-width: 860px;
  margin: 0 auto;
  padding: 12px 16px;
}

.detail-actions > button {
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  min-height: 48px;
  height: 48px;
  padding-right: 0;
  padding-left: 0;
  font-size: 14px;
  white-space: nowrap;
}
</style>
