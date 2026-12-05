<script setup lang="ts">
import type { RegionCityGroup } from '@/utils/regions'
import { computed, nextTick, ref, watch } from 'vue'
import { usePageHeaderLayout } from '@/hooks/usePageHeaderLayout'
import { rentalArt } from '@/utils/rentalArt'

const props = withDefaults(defineProps<{
  open: boolean
  cities: string[]
  provinces?: RegionCityGroup[]
  currentCity?: string
  history?: string[]
  locationLoading?: boolean
}>(), {
  currentCity: '',
  provinces: () => [],
  history: () => [],
  locationLoading: false,
})
const emit = defineEmits<{
  close: []
  select: [city: string]
  locate: []
}>()
const INITIAL_MAP: Record<string, string> = {
  北京市: 'B',
  上海市: 'S',
  天津市: 'T',
  重庆市: 'C',
  广州市: 'G',
  深圳市: 'S',
  成都市: 'C',
  杭州市: 'H',
  南京市: 'N',
  苏州市: 'S',
  武汉市: 'W',
  西安市: 'X',
  郑州市: 'Z',
  长沙市: 'C',
  合肥市: 'H',
  南昌市: 'N',
  福州市: 'F',
  厦门市: 'X',
  济南市: 'J',
  青岛市: 'Q',
  沈阳市: 'S',
  大连市: 'D',
  哈尔滨市: 'H',
  昆明市: 'K',
  贵阳市: 'G',
  海口市: 'H',
  太原市: 'T',
  石家庄市: 'S',
  兰州市: 'L',
  南宁市: 'N',
  乌鲁木齐市: 'W',
  呼和浩特市: 'H',
  宁波市: 'N',
  东莞市: 'D',
  佛山市: 'F',
  珠海市: 'Z',
  惠州市: 'H',
  中山市: 'Z',
  嘉兴市: 'J',
  无锡市: 'W',
  常州市: 'C',
  徐州市: 'X',
  温州市: 'W',
  金华市: 'J',
  泉州市: 'Q',
  烟台市: 'Y',
  唐山市: 'T',
  保定市: 'B',
  洛阳市: 'L',
  芜湖市: 'W',
  蚌埠市: 'B',
  绵阳市: 'M',
  宜昌市: 'Y',
  株洲市: 'Z',
  湘潭市: 'X',
  衡阳市: 'H',
  桂林市: 'G',
  三亚市: 'S',
  拉萨市: 'L',
  银川市: 'Y',
  西宁市: 'X',
  海东市: 'H',
  香港特别行政区: 'X',
  澳门特别行政区: 'A',
  台湾省: 'T',
}

const query = ref('')
const scrollTarget = ref('')
const browseMode = ref<'province' | 'letter'>('province')
const expandedCode = ref<number>()
const pinFailed = ref(false)
const { headerStyle } = usePageHeaderLayout()
const keyword = computed(() => query.value.trim().toLowerCase())
const normalized = (city: string) => city.replace(/(特别行政区|自治州|地区|市)$/, '')
const initial = (city: string) => INITIAL_MAP[city] || INITIAL_MAP[`${city}市`] || '#'
const entries = computed(() => props.cities
  .filter(city => city && city !== '不限城市')
  .map(city => ({ value: city, label: normalized(city), initial: initial(city) })))
const currentProvince = computed(() => props.provinces.find(p => p.cities.includes(props.currentCity)))
const orderedProvinces = computed(() => currentProvince.value
  ? [currentProvince.value, ...props.provinces.filter(p => p.code !== currentProvince.value?.code)]
  : props.provinces)
const filteredEntries = computed(() => {
  if (!keyword.value)
    return entries.value
  const inProvince = new Set(props.provinces.filter(p => p.name.includes(keyword.value)).flatMap(p => p.cities))
  return entries.value.filter(item => item.value.toLowerCase().includes(keyword.value) || inProvince.has(item.value))
})
const sections = computed(() => {
  const grouped = new Map<string, typeof entries.value>()
  for (const item of filteredEntries.value) {
    const key = item.initial
    const list = grouped.get(key) || []
    list.push(item)
    grouped.set(key, list)
  }
  return [...grouped.entries()]
    .sort(([a], [b]) => Number(a === '#') - Number(b === '#') || a.localeCompare(b))
    .map(([key, list]) => ({ key, list, id: key === '#' ? 'city-section-other' : `city-section-${key}` }))
})
const hotCities = computed(() => ['北京市', '上海市', '广州市', '深圳市', '成都市', '杭州市'].filter(city => entries.value.some(item => item.value === city)))
const selectedLabel = computed(() => normalized(props.currentCity || '全国'))

const showProvinces = computed(() => !keyword.value && props.provinces.length > 0 && browseMode.value === 'province')
const showIndex = computed(() => !showProvinces.value && !keyword.value && sections.value.length > 1)

watch([() => props.open, () => currentProvince.value?.code], ([open, code]) => {
  if (open) {
    expandedCode.value = code
  }
  else {
    query.value = ''
    scrollTarget.value = ''
    browseMode.value = 'province'
  }
}, { immediate: true })

async function jump(sectionId: string) {
  scrollTarget.value = ''
  await nextTick()
  scrollTarget.value = sectionId
}
</script>

<template>
  <view v-if="open" class="city-picker-overlay" :style="headerStyle" role="dialog" aria-modal="true" aria-label="城市选择">
    <view class="city-picker-header">
      <button class="city-picker-close app-tap" aria-label="关闭城市选择" @tap="emit('close')">
        <view class="i-carbon-arrow-left text-5" aria-hidden="true" />
      </button>
      <text class="city-picker-title">选择城市</text>
    </view>

    <view class="city-picker-search">
      <view class="i-carbon-search text-5" aria-hidden="true" />
      <input v-model="query" class="city-picker-input" placeholder="搜索省份或城市" :maxlength="30" confirm-type="search" aria-label="搜索城市">
      <button v-if="query" class="city-picker-clear app-tap" aria-label="清除城市搜索" @tap="query = ''">
        <view class="i-carbon-close-filled text-4" aria-hidden="true" />
      </button>
    </view>

    <view v-if="!keyword" class="city-picker-current">
      <image v-if="!pinFailed" class="city-location-art" :src="rentalArt.location" mode="aspectFit" aria-hidden="true" @error="pinFailed = true" />
      <view v-else class="city-location-art i-carbon-location" aria-hidden="true" />
      <view class="city-current-copy">
        <text class="city-current-status">当前范围</text>
        <text class="city-current-name">{{ selectedLabel }}</text>
      </view>
      <button class="city-picker-all app-tap" @tap="emit('select', '')">
        不限城市
      </button>
      <button class="city-picker-locate app-tap" :disabled="locationLoading" @tap="emit('locate')">
        <text class="city-locate-label">{{ locationLoading ? '定位中…' : '使用定位城市' }}</text>
      </button>
    </view>

    <view class="city-picker-body" :class="{ 'has-index': showIndex }">
      <scroll-view class="city-picker-scroll" scroll-y :scroll-into-view="scrollTarget">
        <view class="city-picker-content">
          <view v-if="history.length && !keyword" class="city-picker-section">
            <text class="city-picker-section-title">最近选择</text>
            <view class="city-picker-chips">
              <button v-for="city in history" :key="city" class="city-picker-city app-tap" :aria-pressed="city === currentCity" @tap="emit('select', city)">
                <text class="city-chip" :class="{ 'is-selected': city === currentCity }">{{ normalized(city) }}</text>
              </button>
            </view>
          </view>

          <view v-if="hotCities.length && !keyword" class="city-picker-section">
            <text class="city-picker-section-title">热门城市</text>
            <view class="city-picker-chips city-hot-chips">
              <button v-for="city in hotCities" :key="city" class="city-picker-city app-tap" :aria-pressed="city === currentCity" @tap="emit('select', city)">
                <text class="city-chip" :class="{ 'is-selected': city === currentCity }">{{ normalized(city) }}</text>
              </button>
            </view>
          </view>

          <view v-if="!keyword && provinces.length" class="city-directory-heading">
            <text class="city-picker-section-title">全部城市</text>
            <view class="city-browse-modes">
              <button class="city-mode app-tap" :aria-pressed="browseMode === 'province'" @tap="browseMode = 'province'">
                <text class="city-mode-label" :class="{ 'is-active': browseMode === 'province' }">按省份</text>
              </button>
              <button class="city-mode app-tap" :aria-pressed="browseMode === 'letter'" @tap="browseMode = 'letter'">
                <text class="city-mode-label" :class="{ 'is-active': browseMode === 'letter' }">按字母</text>
              </button>
            </view>
          </view>
          <view v-if="showProvinces" class="city-directory">
            <view v-for="province in orderedProvinces" :key="province.code" class="city-province">
              <button class="city-province-toggle app-tap" :aria-expanded="expandedCode === province.code" :aria-label="(expandedCode === province.code ? '收起' : '展开') + province.name" @tap="expandedCode = expandedCode === province.code ? undefined : province.code">
                <text>{{ province.name }}</text>
                <view class="i-carbon-chevron-down city-chevron" :class="{ 'is-open': expandedCode === province.code }" aria-hidden="true" />
              </button>
              <view v-if="expandedCode === province.code" class="city-province-cities">
                <button v-for="city in province.cities" :key="city" class="city-picker-row app-tap" :class="{ 'is-current': city === currentCity }" :aria-pressed="city === currentCity" @tap="emit('select', city)">
                  <text>{{ normalized(city) }}</text>
                  <view v-if="city === currentCity" class="i-carbon-checkmark city-check" aria-hidden="true" />
                </button>
              </view>
            </view>
          </view>
          <view v-else class="city-directory">
            <view v-for="section in sections" :id="section.id" :key="section.key">
              <view v-if="!keyword" class="city-letter">
                {{ section.key === '#' ? '其他城市' : section.key }}
              </view>
              <button v-for="item in section.list" :key="item.value" class="city-picker-row app-tap" :class="{ 'is-current': item.value === currentCity }" :aria-pressed="item.value === currentCity" @tap="emit('select', item.value)">
                <text>{{ item.label }}</text>
                <view v-if="item.value === currentCity" class="i-carbon-checkmark city-check" aria-hidden="true" />
              </button>
            </view>
            <view v-if="!sections.length" class="city-picker-empty">
              {{ keyword ? '没有找到匹配城市' : '暂无可选城市' }}
            </view>
          </view>
        </view>
      </scroll-view>

      <view v-if="showIndex" class="city-picker-index" aria-label="城市字母索引">
        <scroll-view scroll-y class="city-index-scroll" :style="{ height: `${sections.length * 24}px` }" :show-scrollbar="false">
          <button v-for="section in sections" :key="section.key" class="city-picker-index-item app-tap" :aria-label="section.key === '#' ? '跳到其他城市' : `跳到 ${section.key}`" @tap="jump(section.id)">
            {{ section.key }}
          </button>
        </scroll-view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.city-picker-overlay {
  position: fixed;
  z-index: 2000;
  inset: 0;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding-top: var(--page-status-bar-height);
  overflow: hidden;
  background: var(--app-rental-background);
  color: var(--app-ink);
}
.city-picker-header,
.city-picker-body {
  align-self: center;
  width: 100%;
  max-width: 720px;
}
.city-picker-header {
  display: flex;
  flex: none;
  align-items: center;
  box-sizing: border-box;
  height: var(--page-nav-height);
  padding: 0 16px 0 6px;
  /* #ifdef MP-WEIXIN */
  padding-right: var(--page-capsule-space);
  /* #endif */
}
.city-picker-title {
  font-size: 18px;
  font-weight: 750;
}
.city-picker-close,
.city-picker-clear {
  display: flex;
  flex: 0 0 44px;
  align-items: center;
  justify-content: center;
  height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
}
.city-picker-search {
  display: flex;
  flex: none;
  align-items: center;
  box-sizing: border-box;
  gap: 8px;
  height: 44px;
  align-self: center;
  width: calc(100% - 32px);
  max-width: 688px;
  margin: 4px 0;
  padding: 0 4px 0 12px;
  border: 1px solid var(--app-border);
  border-radius: 24px;
  background: var(--app-surface);
  box-shadow: var(--app-card-shadow);
  color: var(--app-muted);
}
.city-picker-input {
  flex: 1;
  min-width: 0;
  height: 100%;
  color: var(--app-ink);
  font-size: 15px;
}
.city-picker-current {
  display: flex;
  flex: none;
  align-items: center;
  align-self: center;
  gap: 6px;
  width: calc(100% - 32px);
  max-width: 688px;
  min-height: 52px;
  margin-bottom: 4px;
}
.city-location-art {
  flex: 0 0 32px;
  width: 32px;
  height: 32px;
  color: var(--app-brand-blue);
}
.city-current-copy {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
}
.city-current-status {
  flex: none;
  color: var(--app-muted);
  font-size: 12px;
  line-height: 16px;
}
.city-current-name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 15px;
  font-weight: 700;
  line-height: 20px;
}
.city-picker-all,
.city-picker-locate {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: none;
  gap: 4px;
  min-height: 44px;
  padding: 0 5px;
  background: transparent;
  font-size: 13px;
}
.city-picker-all {
  color: var(--app-ink-soft);
}
.city-picker-locate {
  padding: 0;
  color: var(--app-surface);
  font-weight: 600;
}
.city-locate-label {
  padding: 5px 12px;
  border-radius: 100px;
  background: var(--app-brand-hero);
  line-height: 20px;
}
.city-picker-body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  border-radius: 22px 22px 0 0;
  background: var(--app-surface-elevated);
}
.city-picker-scroll {
  height: 100%;
}
.city-picker-content {
  padding: 2px 16px calc(12px + env(safe-area-inset-bottom));
}
.has-index .city-picker-content {
  padding-right: 42px;
}
.city-picker-section {
  padding-top: 12px;
}
.city-picker-section-title {
  display: block;
  color: var(--app-ink);
  font-size: 14px;
  font-weight: 700;
  line-height: 20px;
}
.city-picker-chips {
  display: flex;
  flex-wrap: wrap;
  column-gap: 8px;
}
.city-picker-city {
  display: flex;
  align-items: stretch;
  justify-content: center;
  min-width: 54px;
  max-width: 100%;
  min-height: 44px;
  padding: 6px 0;
  background: transparent;
  font-size: 14px;
}
.city-chip {
  display: block;
  box-sizing: border-box;
  min-width: 100%;
  padding: 6px 12px;
  border-radius: 100px;
  background: var(--app-surface-soft);
  color: var(--app-ink-soft);
  line-height: 20px;
  white-space: normal;
  overflow-wrap: anywhere;
}
.city-chip.is-selected {
  background: var(--app-brand-hero);
  color: var(--app-surface);
  font-weight: 700;
}
.city-hot-chips {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  max-width: 392px;
  column-gap: 6px;
}
.city-hot-chips .city-picker-city {
  min-width: 0;
}
.city-hot-chips .city-chip {
  padding-inline: 4px;
}
@media (max-width: 359px) {
  .city-hot-chips {
    grid-template-columns: repeat(3, minmax(0, 66px));
  }
}
.city-directory-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
}
.city-browse-modes {
  display: flex;
  align-items: center;
}
.city-mode {
  display: flex;
  align-items: center;
  min-height: 44px;
  padding: 0;
  background: transparent;
  font-size: 12px;
}
.city-mode-label {
  padding: 4px 9px;
  border-radius: 100px;
  color: var(--app-muted);
  line-height: 18px;
}
.city-mode-label.is-active {
  background: var(--app-surface-soft);
  color: var(--app-brand-blue);
  font-weight: 700;
}
.city-directory {
  margin-top: 4px;
}
.city-province {
  border-bottom: 1px solid var(--app-border);
}
.city-province-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 44px;
  padding: 6px 4px;
  background: transparent;
  color: var(--app-ink);
  font-size: 15px;
  text-align: left;
}
.city-chevron {
  flex: 0 0 16px;
  color: var(--app-muted);
}
.city-chevron.is-open {
  color: var(--app-brand-blue);
  transform: rotate(180deg);
}
.city-province-cities {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0 6px;
  margin-bottom: 8px;
  padding: 4px 8px;
  border-radius: 12px;
  background: var(--app-surface-soft);
}
.city-letter {
  padding: 4px 8px;
  border-radius: 4px;
  background: var(--app-header-surface);
  color: var(--app-muted);
  font-size: 12px;
  font-weight: 700;
  line-height: 16px;
}
.city-picker-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  min-height: 44px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--app-border);
  border-radius: 0;
  background: transparent;
  color: var(--app-ink);
  font-size: 15px;
  text-align: left;
}
.city-province-cities .city-picker-row {
  justify-content: center;
  gap: 3px;
  padding: 4px 2px;
  border-bottom: 0;
  font-size: 14px;
  text-align: center;
  white-space: normal;
}
.city-picker-row.is-current {
  color: var(--app-brand-blue);
  font-weight: 700;
}
.city-check {
  flex: 0 0 14px;
  font-size: 14px;
}
.city-picker-index {
  position: absolute;
  top: 4px;
  right: 0;
  bottom: calc(4px + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  justify-content: center;
  width: 34px;
}
.city-index-scroll {
  max-height: 100%;
}
.city-picker-index-item {
  width: 100%;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-brand-blue);
  font-size: 12px;
  font-weight: 600;
  line-height: 24px;
}
.city-picker-empty {
  padding: 32px 8px;
  color: var(--app-muted);
  font-size: 14px;
  text-align: center;
}
</style>
