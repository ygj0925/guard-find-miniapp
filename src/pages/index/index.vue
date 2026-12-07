<script setup lang="ts">
import type { Property, RegionNode } from '@/api/property'
import type { HomeBanner, PropertyHome } from '@/api/propertyHome'
import type { HomeFilterChip } from '@/utils/homeFilterChips'
import type { PropertyFilterDraft } from '@/utils/propertyFilters'
import { onLoad, onPageScroll, onPullDownRefresh, onReachBottom, onShareAppMessage, onShareTimeline, onShow, onUnload } from '@dcloudio/uni-app'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { usePageHeaderLayout } from '@/hooks/usePageHeaderLayout'
import { fetchProperties, fetchRegionTree } from '@/api/property'
import { fetchPropertyHome } from '@/api/propertyHome'
import PropertyCard from '@/components/PropertyCard.vue'
import WeChatPageHeader from '@/components/WeChatPageHeader.vue'
import { useTokenStore } from '@/store/token'
import { homeFilterChips } from '@/utils/homeFilterChips'
import { refreshMessageBadge } from '@/utils/messageBadge'
import { buildPropertyFilters, defaultPropertyFilters } from '@/utils/propertyFilters'
import { dialPublicPhone } from '@/utils/dialPublicPhone'
import { toLoginPage } from '@/utils/toLoginPage'
import HomeBanners from '@/components/HomeBanners.vue'
import HomeShortcuts from '@/components/HomeShortcuts.vue'
import CityPickerOverlay from '@/components/CityPickerOverlay.vue'
import { cityNamesFromGroups, regionCityGroups } from '@/utils/regions'
import { rentalArt } from '@/utils/rentalArt'
import HomeFilterPanel from './components/HomeFilterPanel.vue'

definePage({ style: { navigationStyle: 'custom', navigationBarTitleText: '上海泊之湾公寓', backgroundColor: '#F5F7FF', enablePullDownRefresh: true } })
const PAGE_SIZE = 10
const showHomePromotions = import.meta.env.VITE_SHOW_HOME_PROMOTIONS === 'true'
const { headerStyle, updateHeaderLayout } = usePageHeaderLayout()
const filterSticky = ref(false)
const filterHeight = ref(50)
const filterBottom = ref(176)
let filterDocumentTop = Number.POSITIVE_INFINITY
let headerHeight = 48
let currentScrollTop = 0
let disposed = false

function updateStickyState() {
  filterSticky.value = currentScrollTop >= filterDocumentTop - headerHeight
  if (Number.isFinite(filterDocumentTop))
    filterBottom.value = Math.max(headerHeight, filterDocumentTop - currentScrollTop) + filterHeight.value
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
    filterHeight.value = rects[2]?.height || 50
    updateStickyState()
  })
}
onPageScroll((event) => {
  currentScrollTop = Math.max(0, event.scrollTop)
  updateStickyState()
})
onMounted(() => {
  void measureFilterPosition()
  uni.onWindowResize?.(measureFilterPosition)
})
onBeforeUnmount(() => uni.offWindowResize?.(measureFilterPosition))
const draft = reactive(defaultPropertyFilters())
const searchText = ref('')
const applied = ref(buildPropertyFilters(draft))
const filterChips = computed(() => homeFilterChips(applied.value))
watch(() => filterChips.value.length > 0, measureFilterPosition)
const activePanel = ref<'location' | 'layout' | 'rent' | 'more' | 'sort' | ''>('')
const filterError = ref('')
const items = ref<Property[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const loadingMore = ref(false)
const error = ref(false)
const home = ref<PropertyHome>({ supportPhone: null, serviceHours: null, banners: [], activities: [] })
const homeError = ref(false)
const regions = shallowRef<RegionNode[]>([])
const provinces = computed(() => regionCityGroups(regions.value))
const cities = computed(() => ['不限城市', ...cityNamesFromGroups(provinces.value)])
const cityPickerOpen = ref(false)
const cityHistory = ref<string[]>([])
const locationLoading = ref(false)
let locationRequest = 0
const filterTabs = computed(() => {
  const f = applied.value
  const location = f.neighborhood || f.metroStation || f.metroLine || f.district || f.city?.replace(/市$/, '')
  return [
    { key: 'location', label: location || '位置', aria: '选择城市', selected: !!location },
    { key: 'layout', label: '户型', aria: '选择户型', selected: !!(f.propertyType || f.rentalMode || f.roomCount || f.orientation || f.minArea !== undefined || f.maxArea !== undefined || f.priceType === 'sale') },
    { key: 'rent', label: '租金', aria: '筛选租金', selected: f.minPrice !== undefined || f.maxPrice !== undefined },
    { key: 'more', label: '更多', aria: '更多筛选', selected: !!(f.floorLevel || f.highlights || f.availableWithinDays !== undefined) },
    { key: 'sort', label: '排序', aria: '选择房源排序', selected: f.sort !== 'newest' },
  ] as const
})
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
  Object.assign(draft, { city, district: '', neighborhood: '', metroLine: '', metroStation: '' })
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
  if (!showHomePromotions)
    return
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
    if (!disposed)
      regions.value = tree
  }
  catch {}
}
function applyFilters(filters: PropertyFilterDraft = draft) {
  try {
    applied.value = buildPropertyFilters(filters)
    Object.assign(draft, filters)
    filterError.value = ''
    activePanel.value = ''
    void load(1)
    return true
  }
  catch (err) {
    filterError.value = err instanceof Error ? err.message : '筛选条件无效'
    if (!activePanel.value)
      uni.showToast({ title: filterError.value, icon: 'none' })
    return false
  }
}
function togglePanel(panel: typeof activePanel.value) {
  filterError.value = ''
  activePanel.value = activePanel.value === panel ? '' : panel
  if (activePanel.value)
    void measureFilterPosition()
}
function search() {
  applyFilters({ ...draft, keyword: searchText.value })
}
function removeFilter(chip: HomeFilterChip) {
  if (chip.key === 'keyword' && searchText.value.trim() === applied.value.keyword)
    searchText.value = ''
  applyFilters({ ...draft, ...chip.clear })
}
function clearFilters() {
  searchText.value = ''
  applyFilters(defaultPropertyFilters())
}
function scrollToProperties() {
  if (Number.isFinite(filterDocumentTop))
    uni.pageScrollTo({ scrollTop: Math.max(0, filterDocumentTop - headerHeight), duration: 300 })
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
  if (dialPublicPhone(home.value.supportPhone))
    return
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
  searchText.value = ''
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
  activePanel.value = ''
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
  <!-- #ifdef MP-WEIXIN -->
  <page-meta :page-style="activePanel || cityPickerOpen ? 'overflow:hidden' : ''" />
  <!-- #endif -->
  <view class="home-page app-tab-page" :style="headerStyle">
    <image
      class="home-background"
      src="https://xbzw-web.oss-cn-shanghai.aliyuncs.com/assats/bg.png"
      mode="aspectFill"
      aria-hidden="true"
    />
    <view class="home-header-slot">
      <WeChatPageHeader title="泊之湾" art="wanwan" :show-back="false" />
    </view>
    <view class="home-content">
      <view class="search-box">
        <button class="search-button app-tap" :loading="loading" aria-label="搜索房源" @tap="search">
          <view v-if="!loading" class="i-carbon-search text-4" aria-hidden="true" />
        </button>
        <input v-model="searchText" class="search-input min-w-0 flex-1" placeholder="搜索小区名称、地址" aria-label="房源关键词" :maxlength="64" confirm-type="search" @focus="togglePanel('')" @confirm="search">
      </view>
      <view v-if="showHomePromotions" class="secondary-home-content">
        <text class="secondary-title">更多服务</text>
        <HomeShortcuts @select="shortcut" @layout="measureFilterPosition" />
        <HomeBanners :banners="home.banners" @select="bannerTarget" />
      </view>
      <view id="property-results" class="filter-slot" :class="{ 'is-sticky': filterSticky }" :style="filterSticky ? { height: `${filterHeight}px` } : {}">
        <view class="filter-area" :class="{ 'is-sticky': filterSticky }">
          <view class="filter-row">
            <button
              v-for="tab in filterTabs"
              :key="tab.key"
              class="filter-button app-tap"
              :class="{ 'is-open': activePanel === tab.key, 'is-filtered': tab.selected }"
              :aria-label="tab.aria"
              :aria-expanded="activePanel === tab.key"
              aria-haspopup="dialog"
              @tap="togglePanel(tab.key)"
            >
              <text class="truncate" :class="{ 'filter-city-label': tab.key === 'location' }">{{ tab.label }}</text>
              <view class="filter-chevron" aria-hidden="true" />
            </button>
          </view>
          <HomeFilterPanel
            v-if="activePanel"
            :key="activePanel"
            :top="filterBottom"
            :panel="activePanel"
            :filters="draft"
            :regions="regions"
            :error="filterError"
            @close="togglePanel('')"
            @edit="filterError = ''"
            @apply="applyFilters"
            @city="openCityPicker"
          />
          <view v-if="filterChips.length > 0" class="applied-filters">
            <scroll-view class="filter-chip-scroll" scroll-x :show-scrollbar="false" aria-label="已选筛选条件">
              <view class="filter-chip-list">
                <button
                  v-for="chip in filterChips"
                  :key="chip.key"
                  class="filter-chip app-tap"
                  :aria-label="`取消筛选：${chip.label}`"
                  @tap="removeFilter(chip)"
                >
                  <view class="filter-chip-body">
                    <text class="filter-chip-label truncate">{{ chip.label }}</text>
                    <view class="i-carbon-close shrink-0 text-4 text-app-muted" aria-hidden="true" />
                  </view>
                </button>
              </view>
            </scroll-view>
            <button v-if="filterChips.length > 2" class="filter-reset app-tap" aria-label="重置全部筛选" @tap="clearFilters">
              重置
            </button>
          </view>
        </view>
      </view>
      <view v-if="loading" class="property-list" aria-label="正在加载房源">
        <view v-for="n in 2" :key="n" class="skeleton-card">
          <view class="skeleton-image" /><view class="min-w-0 flex-1">
            <view class="skeleton-line w-4/5" /><view class="skeleton-line mt-4 w-3/5" /><view class="skeleton-line mt-4 w-1/2" />
          </view>
        </view>
      </view>
      <view v-else-if="error && !items.length" class="home-empty app-state">
        <view class="i-carbon-cloud-offline text-8" /><text>房源加载失败，请稍后重试</text><button class="app-secondary-button" @tap="load(1)">
          重新加载
        </button>
      </view>
      <template v-else>
        <view v-if="items.length" class="property-list">
          <PropertyCard v-for="item in items" :key="item.id" :item="item" @favorite="favoriteChanged" />
        </view>
        <view v-else class="home-empty app-state">
          <image class="home-empty-art" :src="rentalArt.building" mode="aspectFit" aria-hidden="true" />
          <text>{{ hasFilters ? '没有找到符合条件的房源' : '房源还在准备中，稍后再来看看' }}</text>
          <button v-if="hasFilters" class="app-secondary-button" @tap="clearFilters">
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
    <CityPickerOverlay
      :open="cityPickerOpen"
      :cities="cities"
      :provinces="provinces"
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
  display: flex;
  flex-direction: column;
  overflow-x: hidden;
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
  display: flex;
  flex: 1 0 auto;
  flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: 752px;
  margin: 0 auto;
  padding: 0 16px;
}
.home-header-slot {
  height: var(--page-header-height);
}
.home-empty-art {
  width: 96px;
  height: 82px;
}
.home-empty {
  flex: 1 0 auto;
  gap: 12px;
  padding: 16px 12px;
  color: var(--app-ink-soft);
  font-size: 14px;
  line-height: 22px;
}
.search-box {
  display: flex;
  align-items: center;
  height: 44px;
  margin: 12px 7px 0;
  padding-right: 16px;
  border-radius: 24px;
  background: #fff;
  box-shadow: 0 3px 12px rgba(37, 53, 80, 0.07);
}
.search-input {
  height: 44px;
  color: var(--app-ink);
  font-size: 15px;
}
.search-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin: 0;
  padding: 0;
  background: transparent;
  color: #b6bcc6;
}
.filter-slot {
  position: relative;
  z-index: 20;
  margin: 12px -16px 0;
}
.filter-area {
  background: #fff;
  box-shadow: inset 0 -1px #eef0f4;
}
.filter-area.is-sticky {
  position: fixed;
  top: var(--page-header-height);
  right: 0;
  left: 0;
  z-index: 90;
  max-width: 752px;
  margin: 0 auto;
  box-shadow: 0 3px 10px rgba(35, 52, 85, 0.07);
}
.filter-row {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  padding: 0 2%;
}
.filter-button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  height: 50px;
  margin: 0;
  padding: 0 3px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #172239;
  font-size: 14px;
  font-weight: 400;
  line-height: 1.4;
  white-space: nowrap;
}
.filter-chevron {
  flex: none;
  box-sizing: border-box;
  width: 6px;
  height: 6px;
  margin: -3px 1px 0 0;
  border-right: 1.5px solid;
  border-bottom: 1.5px solid;
  color: #b6bbc4;
  transform: rotate(45deg);
}
.filter-button.is-filtered {
  color: var(--app-brand-blue);
}
.filter-button.is-open {
  position: relative;
  color: #101a2c;
  font-weight: 700;
}
.filter-button.is-open::before {
  position: absolute;
  bottom: 0;
  width: 24px;
  height: 2px;
  border-radius: 2px;
  background: currentColor;
  content: '';
}
.filter-button.is-open .filter-chevron {
  margin-top: 3px;
  color: currentColor;
  transform: rotate(225deg);
}
.applied-filters {
  display: flex;
  align-items: center;
  padding-bottom: 3px;
}
.filter-chip-scroll {
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
  height: 44px;
  white-space: nowrap;
}
.filter-chip-list {
  display: inline-flex;
  gap: 7px;
  padding: 0 14px;
}
.filter-chip,
.filter-reset {
  display: flex;
  flex: none;
  align-items: center;
  width: auto;
  height: 44px;
  margin: 0;
  padding: 0;
  border-radius: 0;
  background: transparent;
  color: #172239;
  font-size: 13px;
  line-height: 20px;
}
.filter-chip-body {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 9px 0 13px;
  border-radius: 16px;
  background: #f3f6fa;
}
.filter-chip-label {
  max-width: 58vw;
}
.filter-reset {
  padding: 0 16px 0 13px;
  background: #fff;
  box-shadow: -5px 0 10px -5px rgba(35, 52, 85, 0.14);
  color: var(--app-brand-blue);
  font-weight: 600;
}
.property-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  margin-top: 10px;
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
  .filter-button {
    font-size: 15px;
  }
}
</style>
