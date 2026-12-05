<script setup lang="ts">
import type { Property } from '@/api/property'
import type { HomeBanner, PropertyHome } from '@/api/propertyHome'
import type { PropertyFilterDraft } from '@/utils/propertyFilters'
import { onLoad, onPageScroll, onPullDownRefresh, onReachBottom, onShareAppMessage, onShareTimeline, onShow, onUnload } from '@dcloudio/uni-app'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useCompactPageHeader, usePageHeaderLayout } from '@/hooks/usePageHeaderLayout'
import { fetchProperties, fetchRegionTree, PROPERTY_TYPE_LABEL } from '@/api/property'
import { fetchPropertyHome } from '@/api/propertyHome'
import PropertyCard from '@/components/PropertyCard.vue'
import WeChatPageHeader from '@/components/WeChatPageHeader.vue'
import { useTokenStore } from '@/store/token'
import { refreshMessageBadge } from '@/utils/messageBadge'
import { buildPropertyFilters, defaultPropertyFilters } from '@/utils/propertyFilters'
import { toLoginPage } from '@/utils/toLoginPage'
import HomeBanners from '@/components/HomeBanners.vue'
import HomeShortcuts from '@/components/HomeShortcuts.vue'
import CityPickerOverlay from '@/components/CityPickerOverlay.vue'
import { regionCityNames } from '@/utils/regions'
import { rentalArt } from '@/utils/rentalArt'

definePage({ style: { navigationStyle: 'custom', navigationBarTitleText: '上海泊之湾公寓', backgroundColor: '#F5F7FF', enablePullDownRefresh: true } })
const PAGE_SIZE = 10
const { compact: compactHeader, updateCompact } = useCompactPageHeader(16)
const { headerStyle, updateHeaderLayout } = usePageHeaderLayout()
const filterSticky = ref(false)
const filterHeight = ref(112)
let filterDocumentTop = Number.POSITIVE_INFINITY
let headerHeight = 48
let currentScrollTop = 0
let disposed = false

function updateStickyState() {
  filterSticky.value = currentScrollTop >= filterDocumentTop - headerHeight
}
async function measureFilterPosition() {
  await nextTick()
  if (disposed || typeof uni.createSelectorQuery !== 'function')
    return
  const query = uni.createSelectorQuery()
  query.select('.filter-slot').boundingClientRect()
  query.select('.home-header-slot').boundingClientRect()
  query.select('.filter-area').boundingClientRect()
  query.exec((rects: UniApp.NodeInfo[]) => {
    if (disposed || !rects?.[0] || !rects[1])
      return
    filterDocumentTop = (rects[0].top || 0) + currentScrollTop
    headerHeight = rects[1].height || 48
    filterHeight.value = rects[2]?.height || 112
    updateStickyState()
  })
}
onPageScroll((event) => {
  currentScrollTop = Math.max(0, event.scrollTop)
  updateCompact(event)
  updateStickyState()
})
onMounted(() => {
  void measureFilterPosition()
  uni.onWindowResize?.(measureFilterPosition)
})
onBeforeUnmount(() => uni.offWindowResize?.(measureFilterPosition))
const draft = reactive(defaultPropertyFilters())
const sheetDraft = reactive(defaultPropertyFilters())
const applied = ref(buildPropertyFilters(draft))
const filterOpen = ref(false)
const filterError = ref('')
const items = ref<Property[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const loadingMore = ref(false)
const error = ref(false)
const home = ref<PropertyHome>({ supportPhone: null, serviceHours: null, banners: [], activities: [] })
const homeError = ref(false)
const cities = ref<string[]>(['不限城市'])
const cityPickerOpen = ref(false)
const cityHistory = ref<string[]>([])
const locationLoading = ref(false)
let locationRequest = 0
const cityLabel = computed(() => applied.value.city ? applied.value.city.replace(/市$/, '') : '不限城市')
type HomeTypeKey = 'whole' | 'room' | 'short' | 'apartment'
const TYPE_TABS: { key: HomeTypeKey, label: string }[] = [
  { key: 'whole', label: '整套' },
  { key: 'room', label: '单间' },
  { key: 'short', label: '民宿短租' },
  { key: 'apartment', label: '公寓' },
]
const PRICE_TABS = [{ key: 'all' as const, label: '全部租售' }, { key: 'rent' as const, label: '出租' }, { key: 'sale' as const, label: '出售' }]
const MODE_TABS = [
  { key: 'all' as const, label: '全部租赁方式' },
  { key: 'whole' as const, label: '整租' },
  { key: 'shared' as const, label: '合租' },
  { key: 'room' as const, label: '单间' },
  { key: 'short' as const, label: '民宿短租' },
]
const UNIT_TABS = [{ key: 'all' as const, label: '全部计价' }, { key: 'month' as const, label: '月租' }, { key: 'day' as const, label: '日租' }]
const SORT_TABS = [{ key: 'newest' as const, label: '最新发布' }, { key: 'priceAsc' as const, label: '价格从低到高' }, { key: 'priceDesc' as const, label: '价格从高到低' }]
const priceIndex = computed(() => PRICE_TABS.findIndex(t => t.key === sheetDraft.priceType))
const modeIndex = computed(() => MODE_TABS.findIndex(t => t.key === sheetDraft.rentalMode))
const unitIndex = computed(() => UNIT_TABS.findIndex(t => t.key === sheetDraft.priceUnit))
const sortIndex = computed(() => SORT_TABS.findIndex(t => t.key === applied.value.sort))
const hasFilters = computed(() => Object.entries(applied.value).some(([key, value]) => key === 'sort' ? value !== 'newest' : value !== undefined))

function readCityHistory() {
  if (typeof uni === 'undefined' || typeof uni.getStorageSync !== 'function')
    return
  const stored = uni.getStorageSync('guard-find-city-history')
  if (Array.isArray(stored))
    cityHistory.value = stored.filter((city): city is string => typeof city === 'string').slice(0, 6)
}

function saveCityHistory(city: string) {
  const next = [city, ...cityHistory.value.filter(item => item !== city)].slice(0, 6)
  cityHistory.value = next
  if (typeof uni !== 'undefined' && typeof uni.setStorageSync === 'function')
    uni.setStorageSync('guard-find-city-history', next)
}

function requestLocation() {
  if (locationLoading.value)
    return
  if (typeof uni.getLocation !== 'function') {
    uni.showToast({ title: '当前设备无法定位，请手动选择城市', icon: 'none' })
    return
  }
  const request = ++locationRequest
  locationLoading.value = true
  uni.getLocation({
    type: 'gcj02',
    geocode: true,
    success: ({ address }) => {
      if (request !== locationRequest)
        return
      const cityName = address?.city || address?.province
      const city = typeof cityName === 'string' && cities.value.find(name =>
        name.replace(/市$/, '') === cityName.trim().replace(/市$/, ''),
      )
      if (city)
        chooseCity(city)
      else
        uni.showToast({ title: '未能确定所在城市，请手动选择', icon: 'none' })
    },
    fail: () => {
      if (request === locationRequest)
        uni.showToast({ title: '定位失败，请手动选择城市', icon: 'none' })
    },
    complete: () => {
      if (request === locationRequest)
        locationLoading.value = false
    },
  })
}

function openCityPicker() {
  cityPickerOpen.value = true
}

function closeCityPicker() {
  locationRequest++
  locationLoading.value = false
  cityPickerOpen.value = false
}

function chooseCity(city: string) {
  draft.city = city
  if (city)
    saveCityHistory(city)
  closeCityPicker()
  applyFilters()
}

let generation = 0
let homeVersion = 0
let firstShow = true
onUnload(() => {
  disposed = true
  locationRequest++
  generation++
  homeVersion++
})
onShareAppMessage(() => ({ title: `${import.meta.env.VITE_APP_TITLE} · 精选房源`, path: '/pages/index/index' }))
onShareTimeline(() => ({ title: `${import.meta.env.VITE_APP_TITLE} · 精选房源` }))

async function load(targetPage: number, mode: 'initial' | 'more' = 'initial') {
  if (mode === 'more' && (loading.value || loadingMore.value))
    return
  const current = ++generation
  error.value = false
  loadingMore.value = mode === 'more'
  loading.value = mode === 'initial'
  if (mode === 'initial') {
    items.value = []
    total.value = 0
  }
  try {
    const resp = await fetchProperties({ page: targetPage, size: PAGE_SIZE, ...applied.value })
    if (current !== generation)
      return
    items.value = mode === 'more' ? [...items.value, ...resp.list] : resp.list
    total.value = resp.total
    page.value = targetPage
  }
  catch {
    if (current === generation)
      error.value = true
  }
  finally {
    if (current === generation) {
      loading.value = false
      loadingMore.value = false
    }
  }
}
async function loadHome() {
  const current = ++homeVersion
  homeError.value = false
  try {
    const result = await fetchPropertyHome({ hideErrorToast: true })
    if (current === homeVersion)
      home.value = result
  }
  catch {
    if (current === homeVersion)
      homeError.value = true
  }
  finally {
    if (!disposed && current === homeVersion)
      void measureFilterPosition()
  }
}
async function loadCities() {
  try {
    const tree = await fetchRegionTree()
    const names = regionCityNames(tree)
    if (!disposed)
      cities.value = ['不限城市', ...new Set(names)]
  }
  catch {}
}
function applyFilters(filters: PropertyFilterDraft = draft) {
  try {
    applied.value = buildPropertyFilters(filters)
    Object.assign(draft, filters)
    filterError.value = ''
    void load(1)
    return true
  }
  catch (err) {
    if (!filterOpen.value)
      openFilter()
    filterError.value = err instanceof Error ? err.message : '筛选条件无效'
    return false
  }
}
function isTypeActive(key: HomeTypeKey) {
  if (key === 'apartment')
    return applied.value.propertyType === 'apartment'
  return !applied.value.propertyType && applied.value.rentalMode === key
}
function selectType(key: HomeTypeKey) {
  const city = draft.city
  Object.assign(draft, defaultPropertyFilters(), { city, priceType: 'rent' })
  if (key === 'apartment') {
    draft.propertyType = 'apartment'
    draft.rentalMode = 'all'
    draft.priceUnit = 'month'
  }
  else {
    draft.rentalMode = key
    draft.priceUnit = key === 'short' ? 'day' : 'month'
  }
  applyFilters()
}
function selectPrice(event: { detail: { value: string | number } }) {
  sheetDraft.priceType = PRICE_TABS[Number(event.detail.value)].key
  sheetDraft.rentalMode = 'all'
  sheetDraft.priceUnit = 'all'
  sheetDraft.minPrice = ''
  sheetDraft.maxPrice = ''
}
function selectMode(event: { detail: { value: string | number } }) {
  sheetDraft.rentalMode = MODE_TABS[Number(event.detail.value)].key
  sheetDraft.priceUnit = sheetDraft.rentalMode === 'short' ? 'day' : sheetDraft.rentalMode === 'all' ? 'all' : 'month'
  sheetDraft.minPrice = ''
  sheetDraft.maxPrice = ''
}
function selectUnit(event: { detail: { value: string | number } }) {
  sheetDraft.priceUnit = UNIT_TABS[Number(event.detail.value)].key
  sheetDraft.rentalMode = 'all'
  sheetDraft.minPrice = ''
  sheetDraft.maxPrice = ''
}
function selectSort(event: { detail: { value: string | number } }) {
  draft.sort = SORT_TABS[Number(event.detail.value)].key
  applyFilters()
}
function clearFilters() {
  Object.assign(draft, defaultPropertyFilters())
  applyFilters()
}
function scrollToProperties() {
  if (Number.isFinite(filterDocumentTop))
    uni.pageScrollTo({ scrollTop: Math.max(0, filterDocumentTop - headerHeight), duration: 300 })
}
function openFilter() {
  Object.assign(sheetDraft, draft)
  filterError.value = ''
  filterOpen.value = true
}
function resetSheetFilters() {
  Object.assign(sheetDraft, defaultPropertyFilters())
  filterError.value = ''
}
function applySheetFilters() {
  if (applyFilters(sheetDraft)) {
    filterOpen.value = false
    scrollToProperties()
  }
}
function openChat() {
  if (!useTokenStore().updateNowTime().hasLogin) {
    toLoginPage()
    return
  }
  uni.navigateTo({ url: '/pages/message/chat?mode=support' })
}
function phone() {
  if (homeError.value) {
    uni.showToast({ title: '咨询信息加载失败，请重试', icon: 'none' })
    void loadHome()
    return
  }
  if (home.value.supportPhone) {
    uni.makePhoneCall({ phoneNumber: home.value.supportPhone })
    return
  }
  uni.showModal({ title: '电话暂未配置', content: '可以通过在线咨询联系公寓管家。', confirmText: '在线咨询', success: (r) => {
    if (r.confirm)
      openChat()
  } })
}
function shortcut(key: string) {
  if (key === 'map') {
    uni.navigateTo({ url: `/pages/property/map?city=${encodeURIComponent(applied.value.city || '')}` })
    return
  }
  if (key === 'phone') {
    phone()
    return
  }
  if (key === 'chat') {
    openChat()
    return
  }
  if (key === 'support') {
    uni.navigateTo({ url: '/pages/message/support' })
    return
  }
  if (key === 'activities') {
    uni.navigateTo({ url: '/pages/property/activities' })
    return
  }
  const city = draft.city
  Object.assign(draft, defaultPropertyFilters(), { city })
  if (key === 'recommended') {
    draft.recommended = true
  }
  else if (key === 'apartment') {
    draft.propertyType = 'apartment'
    draft.priceType = 'rent'
  }
  else if (key === 'whole' || key === 'room' || key === 'short') {
    draft.priceType = 'rent'
    draft.rentalMode = key
    draft.priceUnit = key === 'short' ? 'day' : 'month'
  }
  applyFilters()
  scrollToProperties()
}
function bannerTarget(banner: HomeBanner) {
  if (banner.targetType === 'property' && banner.targetId)
    uni.navigateTo({ url: `/pages/property/detail?id=${encodeURIComponent(banner.targetId)}` })
  else if (banner.targetType === 'activity' && banner.targetId)
    uni.navigateTo({ url: `/pages/property/activities?id=${encodeURIComponent(banner.targetId)}` })
  else shortcut(banner.targetType)
}
function favoriteChanged(id: Property['id'], favorited: boolean) {
  items.value = items.value.map(item => item.id === id ? { ...item, isFavorited: favorited } : item)
}
onLoad(() => {
  updateHeaderLayout()
  readCityHistory()
  void load(1)
  void loadHome()
  void loadCities()
})
onShow(() => {
  void refreshMessageBadge()
  if (firstShow) {
    firstShow = false
    return
  }
  void load(1)
  void loadHome()
})
onPullDownRefresh(() => {
  Promise.all([load(1), loadHome()]).finally(() => uni.stopPullDownRefresh())
})
onReachBottom(() => {
  if (!error.value && items.value.length < total.value && !loadingMore.value)
    void load(page.value + 1, 'more')
})
</script>

<template>
  <view class="home-page app-tab-page" :style="headerStyle">
    <image
      class="home-background"
      src="https://xbzw-web.oss-cn-shanghai.aliyuncs.com/assats/bg.png"
      mode="aspectFill"
      aria-hidden="true"
    />
    <WeChatPageHeader title="泊之湾" art="wanwan" :show-back="false" :compact="compactHeader" overlay-only>
      <template #action>
        <button class="home-city-pill app-tap" aria-label="更换首页城市" :aria-expanded="cityPickerOpen" @tap="openCityPicker">
          <view class="home-city-label">
            <text class="truncate">{{ cityLabel }}</text>
            <view class="i-carbon-chevron-down shrink-0 text-3" aria-hidden="true" />
          </view>
        </button>
      </template>
    </WeChatPageHeader>
    <view class="home-header-slot">
      <view class="home-header-content" :class="{ 'is-covered': compactHeader }">
        <image class="home-brand-mark" :src="rentalArt.wanwan" mode="aspectFit" aria-hidden="true" />
        <text class="brand-name">泊之湾</text>
        <button class="home-city-pill app-tap" aria-label="更换首页城市" :aria-expanded="cityPickerOpen" @tap="openCityPicker">
          <view class="home-city-label">
            <text class="truncate">{{ cityLabel }}</text>
            <view class="i-carbon-chevron-down shrink-0 text-3" aria-hidden="true" />
          </view>
        </button>
      </view>
    </view>
    <view class="home-content">
      <text class="home-header-slogan">投一处，安心住下。</text>
      <view class="search-box">
        <view class="i-carbon-search shrink-0 text-7 text-brand-blue" aria-hidden="true" />
        <input v-model="draft.keyword" class="search-input min-w-0 flex-1" placeholder="搜索小区、地铁、商圈或地址" aria-label="房源关键词" :maxlength="64" confirm-type="search" @confirm="applyFilters()">
        <button class="search-button app-tap" :loading="loading" aria-label="搜索房源" @tap="applyFilters()">
          <text class="search-button-label">搜索</text>
        </button>
      </view>
      <view class="secondary-home-content">
        <text class="secondary-title">更多服务</text>
        <HomeShortcuts @select="shortcut" @layout="measureFilterPosition" />
        <HomeBanners :banners="home.banners" @select="bannerTarget" />
      </view>
      <view id="property-results" class="filter-slot" :class="{ 'is-sticky': filterSticky }" :style="filterSticky ? { height: `${filterHeight}px` } : {}">
        <view class="filter-area" :class="{ 'is-sticky': filterSticky }">
          <view class="type-tabs">
            <button v-for="tab in TYPE_TABS" :key="tab.key" class="type-tab app-tap" :class="isTypeActive(tab.key) ? 'type-active' : ''" :aria-pressed="isTypeActive(tab.key)" @tap="selectType(tab.key)">
              {{ tab.label }}
            </button>
          </view>
          <view class="filter-row">
            <button class="filter-button app-tap" :aria-expanded="cityPickerOpen" aria-label="选择城市" @tap="openCityPicker">
              <text class="filter-city-label">{{ cityLabel }}</text><view class="i-carbon-chevron-down ml-auto shrink-0 text-3" aria-hidden="true" />
            </button>
            <button class="filter-button app-tap" :class="filterOpen ? 'filter-button-active' : ''" :aria-expanded="filterOpen" aria-haspopup="dialog" aria-label="筛选价格和租赁方式" @tap="openFilter">
              <view class="i-carbon-filter shrink-0 text-4" aria-hidden="true" /><text>筛选</text>
            </button>
            <picker class="sort-picker min-w-0" :range="SORT_TABS" range-key="label" :value="sortIndex" @change="selectSort">
              <view class="filter-button" role="button" aria-label="选择房源排序">
                <text class="truncate">{{ SORT_TABS[sortIndex].label }}</text><view class="i-carbon-chevron-down ml-auto shrink-0 text-3" />
              </view>
            </picker>
          </view>
        </view>
      </view>
      <view v-if="hasFilters" class="active-filters">
        <text class="min-w-0 flex-1 break-words">{{ [applied.recommended && '运营推荐', applied.propertyType && PROPERTY_TYPE_LABEL[applied.propertyType], applied.city, applied.keyword, applied.priceUnit === 'day' && '日租', applied.priceUnit === 'month' && '月租'].filter(Boolean).join(' · ') || '已筛选房源' }}</text>
        <button class="reset-filter-button app-tap" @tap="clearFilters">
          重置筛选
        </button>
      </view>
      <view v-if="!loading && !error && items.length" class="result-summary" aria-live="polite">
        <text>为你找到</text><text class="result-count">{{ total }}</text><text>套房源</text>
      </view>
      <view v-if="loading" class="property-list" aria-label="正在加载房源">
        <view v-for="n in 2" :key="n" class="skeleton-card">
          <view class="skeleton-image" /><view class="min-w-0 flex-1">
            <view class="skeleton-line w-4/5" /><view class="skeleton-line mt-4 w-3/5" /><view class="skeleton-line mt-4 w-1/2" />
          </view>
        </view>
      </view>
      <view v-else-if="error && !items.length" class="app-state">
        <view class="i-carbon-cloud-offline text-8" /><text>房源加载失败，请稍后重试</text><button class="app-secondary-button" @tap="load(1)">
          重新加载
        </button>
      </view>
      <template v-else>
        <view v-if="items.length" class="property-list">
          <PropertyCard v-for="item in items" :key="item.id" :item="item" @favorite="favoriteChanged" />
        </view>
        <view v-else class="home-empty app-state">
          <image class="home-empty-art" :src="rentalArt.building" mode="aspectFit" aria-hidden="true" /><text>{{ hasFilters ? '没有找到符合条件的房源' : '房源还在准备中，稍后再来看看' }}</text><button v-if="hasFilters" class="app-secondary-button" @tap="clearFilters">
            查看全部房源
          </button>
        </view>
        <view v-if="error && items.length" class="app-state !py-4">
          <text>加载失败，已保留当前房源</text><button class="app-secondary-button" @tap="load(page + 1, 'more')">
            重试加载
          </button>
        </view>
        <text v-else-if="loadingMore" class="block py-5 text-center text-xs text-app-muted">正在加载更多…</text>
        <text v-else-if="items.length && items.length >= total" class="block py-5 text-center text-xs text-app-muted">已展示全部房源</text>
      </template>
    </view>
    <wd-popup
      v-model="filterOpen"
      position="bottom"
      :z-index="2000"
      :duration="220"
      round
      safe-area-inset-bottom
      root-portal
      modal-style="background: rgba(20, 38, 83, 0.38)"
      custom-style="max-width: 520px; margin: 0 auto; overflow: hidden; --wot-popup-radius: 24px"
    >
      <view class="filter-sheet" role="dialog" aria-modal="true" aria-label="房源筛选">
        <view class="filter-sheet-header">
          <text class="filter-sheet-title">筛选房源</text>
          <button class="filter-sheet-close app-tap" aria-label="关闭筛选" @tap="filterOpen = false">
            <view class="i-carbon-close text-6" aria-hidden="true" />
          </button>
        </view>
        <scroll-view class="filter-sheet-scroll" scroll-y>
          <view class="filter-sheet-fields">
            <view class="grid grid-cols-2 gap-3">
              <view class="min-w-0">
                <text class="filter-field-label">租售类型</text>
                <picker class="filter-price-picker" :range="PRICE_TABS" range-key="label" :value="priceIndex" @change="selectPrice">
                  <view class="panel-picker" role="button" aria-label="选择租售类型">
                    <text class="truncate">{{ PRICE_TABS[priceIndex].label }}</text>
                    <view class="i-carbon-chevron-down shrink-0" aria-hidden="true" />
                  </view>
                </picker>
              </view>
              <view v-if="sheetDraft.priceType === 'rent'" class="min-w-0">
                <text class="filter-field-label">租赁方式</text>
                <picker :range="MODE_TABS" range-key="label" :value="modeIndex" @change="selectMode">
                  <view class="panel-picker" role="button" aria-label="选择租赁方式">
                    <text class="truncate">{{ MODE_TABS[modeIndex].label }}</text>
                    <view class="i-carbon-chevron-down shrink-0" aria-hidden="true" />
                  </view>
                </picker>
              </view>
              <view v-if="sheetDraft.priceType === 'rent'" class="min-w-0">
                <text class="filter-field-label">计价单位</text>
                <picker :range="UNIT_TABS" range-key="label" :value="unitIndex" @change="selectUnit">
                  <view class="panel-picker" role="button" aria-label="选择计价单位">
                    <text class="truncate">{{ UNIT_TABS[unitIndex].label }}</text>
                    <view class="i-carbon-chevron-down shrink-0" aria-hidden="true" />
                  </view>
                </picker>
              </view>
            </view>
            <view>
              <text class="filter-field-label">城市</text>
              <input v-model="sheetDraft.city" class="panel-input" placeholder="不限城市，如上海市" aria-label="城市筛选" :maxlength="50" confirm-type="done">
            </view>
            <view>
              <text class="filter-field-label">价格区间（元）</text>
              <view class="grid grid-cols-2 gap-3">
                <input v-model="sheetDraft.minPrice" type="digit" class="panel-input min-w-0" placeholder="最低价格" aria-label="最低价格" :maxlength="13">
                <input v-model="sheetDraft.maxPrice" type="digit" class="panel-input min-w-0" placeholder="最高价格" aria-label="最高价格" :maxlength="13">
              </view>
            </view>
          </view>
        </scroll-view>
        <view class="filter-sheet-footer">
          <text v-if="filterError" class="filter-sheet-error" role="alert">{{ filterError }}</text>
          <view class="filter-sheet-actions">
            <button class="app-secondary-button filter-sheet-reset" @tap="resetSheetFilters">
              重置
            </button>
            <button class="app-primary-button filter-sheet-apply" @tap="applySheetFilters">
              应用筛选
            </button>
          </view>
        </view>
      </view>
    </wd-popup>
    <CityPickerOverlay
      :open="cityPickerOpen"
      :cities="cities"
      :current-city="applied.city"
      :history="cityHistory"
      :location-loading="locationLoading"
      @close="closeCityPicker"
      @select="chooseCity"
      @locate="requestLocation"
    />
  </view>
</template>

<style scoped>
.home-page {
  --page-header-height: calc(var(--page-status-bar-height) + var(--page-nav-height));
  position: relative;
  box-sizing: border-box;
  overflow-x: hidden;
  padding-bottom: 0;
  min-height: calc(100vh + env(safe-area-inset-bottom));
  min-height: calc(var(--app-viewport-height, 100vh) + env(safe-area-inset-bottom));
  color: var(--app-ink);
  background: var(--app-home-hero-background);
}
.home-background {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.home-content {
  position: relative;
  z-index: 1;
  max-width: 720px;
  margin: 0 auto;
  padding: 0 16px calc(var(--app-page-bottom-safe) + 24px);
}
.home-header-slot {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  height: var(--page-header-height);
  padding-top: var(--page-status-bar-height);
}
.home-header-content {
  display: flex;
  align-items: center;
  gap: 8px;
  box-sizing: border-box;
  height: var(--page-nav-height);
  max-width: 720px;
  margin: 0 auto;
  padding: 0 16px;
  /* #ifdef MP-WEIXIN */
  padding-right: var(--page-capsule-space);
  /* #endif */
}
.home-header-content.is-covered {
  visibility: hidden;
}
.home-brand-mark {
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
}
.home-city-pill {
  display: inline-flex;
  align-items: center;
  min-width: 0;
  min-height: 44px;
  max-width: 112px;
  margin: 0;
  padding: 0;
  border: 0;
  background: transparent;
}
.home-city-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  padding: 0 8px;
  border-radius: 100px;
  background: var(--app-surface-soft);
  color: var(--app-ink-soft);
  font-size: 12px;
  line-height: 28px;
}
.home-empty-art {
  width: 78px;
  height: 66px;
}
.home-empty {
  min-height: 126px;
  padding: 18px 12px;
}
.brand-name {
  display: block;
  min-width: 0;
  overflow: hidden;
  color: var(--app-ink);
  font-size: 22px;
  font-weight: 700;
  line-height: 32px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.home-header-slogan {
  display: block;
  padding-top: 4px;
  color: var(--app-ink-soft);
  font-size: 14px;
  line-height: 22px;
  white-space: nowrap;
}
.search-box {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 52px;
  margin-top: 16px;
  padding: 0 15px;
  border: 1px solid #edf1f8;
  border-radius: 16px;
  background: #fff;
  box-shadow: 0 2px 8px rgba(61, 90, 163, 0.04);
}
.search-input {
  height: 52px;
  color: var(--app-ink);
  font-size: 15px;
}
.search-button {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 42px;
  min-height: 42px;
  padding: 0;
  background: transparent;
  color: var(--app-brand-blue);
}
.search-button-label {
  font-size: 14px;
  font-weight: 600;
}
.type-tabs {
  display: flex;
  gap: 6px;
  margin: 0;
}
.type-tab {
  position: relative;
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 0 4px;
  border: 0;
  border-radius: 12px;
  background: transparent;
  color: var(--app-muted);
  font-size: 14px;
  font-weight: 600;
  line-height: 44px;
  white-space: nowrap;
}
.type-active {
  background: var(--app-brand-hero);
  color: #fff;
}
.filter-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 72px minmax(0, 1fr);
  gap: 8px;
  margin: 8px 0 0;
}
.filter-slot {
  position: relative;
  z-index: 20;
  margin: 16px 0;
}
.filter-area {
  position: relative;
  z-index: 20;
  box-sizing: border-box;
  border-bottom: 1px solid transparent;
  padding: 8px 0;
}
.filter-area.is-sticky {
  position: fixed;
  top: var(--page-header-height);
  right: 0;
  left: 0;
  box-sizing: border-box;
  z-index: 90;
  width: 100%;
  padding: 8px 16px;
  border-bottom: 1px solid #e4ebf7;
  background: rgba(248, 250, 255, 0.98);
  box-shadow: 0 8px 18px rgba(54, 79, 144, 0.08);
}
.sort-picker {
  flex: 1.15;
}
.filter-button.filter-button-active {
  color: var(--app-brand-blue);
  background: #e0e7ff;
}
.filter-button {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 5px;
  box-sizing: border-box;
  min-width: 0;
  width: 100%;
  height: 44px;
  padding: 0 8px;
  border: 1px solid #e6ecf7;
  border-radius: 12px;
  background: #fff;
  color: var(--app-ink);
  font-size: 13px;
  line-height: 1.4;
}
.filter-city-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.filter-sheet {
  display: flex;
  flex-direction: column;
  height: min(480px, calc(var(--app-viewport-height, 100vh) - 56px));
  background: var(--app-surface, #fff);
}
.filter-sheet-header {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  padding: 8px 16px 8px 20px;
}
.filter-sheet-title {
  color: var(--app-ink, #0b1e50);
  font-size: 19px;
  font-weight: 700;
}
.filter-sheet-close {
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--app-surface-soft, #edf4ff);
  color: var(--app-ink-soft, #465a7b);
}
.filter-sheet-scroll {
  flex: 1;
  height: 0;
  min-height: 0;
}
.filter-sheet-fields {
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding: 4px 20px 16px;
}
.filter-field-label {
  display: block;
  margin-bottom: 6px;
  color: var(--app-ink, #0b1e50);
  font-size: 13px;
  font-weight: 600;
}
.filter-sheet-footer {
  flex-shrink: 0;
  padding: 12px 20px 16px;
  border-top: 1px solid var(--app-border, #dce7fa);
  background: var(--app-surface, #fff);
}
.filter-sheet-actions {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.45fr);
  gap: 12px;
}
.filter-sheet-reset,
.filter-sheet-apply {
  width: 100%;
  min-width: 0;
  border-radius: 14px;
  white-space: nowrap;
}
.filter-sheet-reset {
  border-color: #dce7fa;
  color: #145bce;
}
.filter-sheet-apply {
  background: var(--app-brand-hero, linear-gradient(152deg, #267fe4, #0847c9));
}
.filter-sheet-error {
  display: block;
  margin-bottom: 8px;
  color: var(--app-danger, #a8263d);
  font-size: 13px;
}
.panel-picker {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 44px;
  padding: 0 10px;
  border-radius: 12px;
  background: var(--app-surface-soft, #edf4ff);
  color: var(--app-ink, #0b1e50);
  font-size: 13px;
}
.panel-input {
  box-sizing: border-box;
  width: 100%;
  height: 44px;
  padding: 0 10px;
  border: 1px solid var(--app-border, #dce7fa);
  border-radius: 12px;
  background: var(--app-surface-soft, #edf4ff);
  color: var(--app-ink, #0b1e50);
  font-size: 14px;
}
.active-filters {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 2px;
  padding: 8px 2px;
  color: var(--app-muted);
  font-size: 12px;
}
.reset-filter-button {
  flex-shrink: 0;
  min-height: 44px;
  padding: 0 8px;
  background: transparent;
  color: var(--app-brand-blue);
  font-size: 12px;
}
.result-summary {
  display: flex;
  align-items: baseline;
  gap: 4px;
  margin: 6px 2px 10px;
  color: var(--app-muted);
  font-size: 12px;
}
.result-count {
  color: var(--app-ink);
  font-size: 14px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.property-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.skeleton-card {
  display: flex;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--app-border);
  border-radius: var(--app-card-radius);
  background: #fff;
}
.skeleton-image {
  width: 34%;
  height: 118px;
  border-radius: 13px;
  background: #e8eefb;
}
.skeleton-line {
  height: 15px;
  border-radius: 5px;
  background: #e8eefb;
}
.secondary-home-content {
  margin-top: 16px;
  padding-top: 0;
}
.secondary-title {
  display: none;
}
@media (min-width: 420px) {
  .search-box {
    height: 58px;
  }
  .filter-button {
    font-size: 15px;
  }
}
</style>
