<script setup lang="ts">
import type { PropertySort, RegionNode, RentalMode } from '@/api/property'
import type { PropertyFilterDraft } from '@/utils/propertyFilters'
import { computed, ref, watch } from 'vue'
import { defaultPropertyFilters, PROPERTY_HIGHLIGHTS, PROPERTY_ORIENTATIONS } from '@/utils/propertyFilters'
import HomeLocationPanel from './HomeLocationPanel.vue'

// #ifdef MP-WEIXIN
defineOptions({ options: { virtualHost: true } })
// #endif

const props = defineProps<{
  top: number
  panel: 'location' | 'layout' | 'rent' | 'more' | 'sort'
  filters: PropertyFilterDraft
  regions: RegionNode[]
  error: string
}>()
const emit = defineEmits<{
  apply: [filters: PropertyFilterDraft]
  close: []
  city: []
  edit: []
}>()

const rooms = [1, 2, 3, 4, 5]
const modes = [{ key: 'whole', label: '整租' }, { key: 'shared', label: '合租' }] as const
const moreTabs = ['楼层', '亮点', '入住时间']
const floors = [
  { label: '不限', value: '' },
  { label: '低楼层', value: 'low' },
  { label: '中楼层', value: 'middle' },
  { label: '高楼层', value: 'high' },
] as const
const availability = [
  { label: '不限', value: null },
  { label: '随时入住', value: 0 },
  { label: '10天内', value: 10 },
  { label: '30天内', value: 30 },
  { label: '60天内', value: 60 },
]
const sorts: { key: PropertySort, label: string }[] = [
  { key: 'newest', label: '最新发布' },
  { key: 'priceAsc', label: '价格从低到高' },
  { key: 'priceDesc', label: '价格从高到低' },
  { key: 'areaAsc', label: '面积从小到大' },
  { key: 'areaDesc', label: '面积从大到小' },
]
function ranges(stops: number[], unit: string) {
  const last = stops[stops.length - 1]
  return [
    { label: '不限', min: '', max: '' },
    { label: `${stops[0]}${unit}以下`, min: '', max: String(stops[0]) },
    ...stops.slice(1).map((end, index) => ({
      label: `${stops[index]}-${end}${unit === '㎡' ? unit : ''}`,
      min: String(stops[index]),
      max: String(end),
    })),
    { label: `${last}${unit}以上`, min: String(last), max: '' },
  ]
}
const areas = ranges([30, 50, 70, 90, 120, 150, 200], '㎡')
const monthly = ranges([1000, 2000, 3000, 4000, 5000, 8000, 10000, 20000, 50000], '元')
const daily = ranges([100, 200, 300, 400, 500, 800, 1000, 2000], '元')
const draft = ref(defaultPropertyFilters())
const moreTab = ref('楼层')
const dailyRent = computed(() => draft.value.priceUnit === 'day')
const hasPrice = computed(() => !!(draft.value.minPrice || draft.value.maxPrice))
const selectedCount = computed(() => {
  const f = draft.value
  switch (props.panel) {
    case 'layout':
      return [f.rentalMode !== 'all', f.roomCount, f.propertyType !== 'all', f.orientation, f.minArea || f.maxArea, f.priceType === 'sale'].filter(Boolean).length
    case 'location':
      return Number(Boolean(f.city || f.district || f.metroLine))
    case 'rent':
      return Number(hasPrice.value)
    case 'more':
      return Number(!!f.floorLevel) + f.highlights.length + Number(f.availableWithinDays !== null)
    default:
      return 0
  }
})
watch(() => props.panel, (panel) => {
  draft.value = { ...props.filters, highlights: [...props.filters.highlights] }
  moreTab.value = '楼层'
  if (panel === 'rent' && draft.value.priceType === 'sale')
    setPrice('', '')
}, { immediate: true })
watch([() => draft.value.minPrice, () => draft.value.maxPrice], () => {
  if (props.error)
    emit('edit')
})

function setPrice(min: string, max: string) {
  draft.value.minPrice = min
  draft.value.maxPrice = max
}
function setArea(min: string, max: string) {
  draft.value.minArea = min
  draft.value.maxArea = max
}
function selectSort(sort: PropertySort) {
  emit('apply', { ...draft.value, sort })
}
function selectMode(mode: RentalMode) {
  const f = draft.value
  const unit = mode === 'short' ? 'day' : 'month'
  if (f.priceType === 'sale' || (f.priceUnit !== 'all' && f.priceUnit !== unit))
    setPrice('', '')
  f.priceType = 'rent'
  f.rentalMode = f.rentalMode === mode ? 'all' : mode
  f.priceUnit = unit
  if (f.rentalMode === 'all' && !hasPrice.value) {
    f.priceUnit = 'all'
    f.priceType = 'all'
  }
}
function selectSale() {
  const f = draft.value
  f.priceType = f.priceType === 'sale' ? 'all' : 'sale'
  f.rentalMode = 'all'
  f.priceUnit = 'all'
  setPrice('', '')
}
function toggleFeature(feature: string) {
  const values = draft.value.highlights
  const index = values.indexOf(feature)
  if (index < 0)
    values.push(feature)
  else
    values.splice(index, 1)
}
function reset() {
  const f = draft.value
  switch (props.panel) {
    case 'location':
      Object.assign(f, { city: '', district: '', neighborhood: '', metroLine: '', metroStation: '' })
      break
    case 'layout':
      Object.assign(f, { roomCount: null, orientation: '', minArea: '', maxArea: '', rentalMode: 'all', propertyType: 'all' })
      if (!hasPrice.value)
        Object.assign(f, { priceType: 'all', priceUnit: 'all' })
      break
    case 'rent':
      setPrice('', '')
      break
    case 'more':
      Object.assign(f, { floorLevel: '', highlights: [], availableWithinDays: null })
      break
  }
}
function confirm() {
  const f = draft.value
  if (props.panel === 'rent') {
    if (hasPrice.value) {
      f.priceType = 'rent'
      f.priceUnit = dailyRent.value ? 'day' : 'month'
    }
    else if (f.rentalMode === 'all' && f.priceType === 'rent') {
      f.priceType = 'all'
      f.priceUnit = 'all'
    }
  }
  emit('apply', f)
}
</script>

<template>
  <view class="filter-overlay" :style="{ top: `${top}px` }">
    <view class="filter-mask" aria-label="关闭筛选" @tap="emit('close')" @touchmove.stop.prevent />
    <view class="filter-panel" :class="{ 'sort-panel': panel === 'sort' }" role="dialog" aria-label="房源筛选">
      <view v-if="panel === 'location'" class="panel-content">
        <HomeLocationPanel v-model="draft" :regions="regions" @city="emit('city')" />
      </view>
      <view v-else-if="panel === 'layout'" class="panel-content">
        <view class="panel-sidebar">
          <button v-for="mode in modes" :key="mode.key" class="side-tab app-tap" :class="{ selected: (draft.rentalMode === 'shared' ? 'shared' : 'whole') === mode.key }" :aria-pressed="draft.rentalMode === mode.key" @tap="selectMode(mode.key)">
            {{ mode.label }}
          </button>
        </view>
        <scroll-view scroll-y class="panel-scroll">
          <view class="panel-fields">
            <text class="group-title">居室</text>
            <view class="choice-grid">
              <button v-for="room in rooms" :key="room" class="choice app-tap" :class="{ selected: draft.roomCount === room }" :aria-pressed="draft.roomCount === room" @tap="draft.roomCount = draft.roomCount === room ? null : room">
                {{ room }}居{{ room === 5 ? '+' : '' }}
              </button>
              <button class="choice app-tap" :class="{ selected: draft.propertyType === 'villa' }" @tap="draft.propertyType = draft.propertyType === 'villa' ? 'all' : 'villa'">
                别墅
              </button>
            </view>
            <text class="group-title">朝向</text>
            <view class="choice-grid">
              <button v-for="direction in PROPERTY_ORIENTATIONS" :key="direction" class="choice app-tap" :class="{ selected: draft.orientation === direction }" :aria-pressed="draft.orientation === direction" @tap="draft.orientation = draft.orientation === direction ? '' : direction">
                {{ direction }}
              </button>
            </view>
            <text class="group-title">面积</text>
            <view class="choice-grid compact">
              <button v-for="area in areas" :key="area.label" class="choice app-tap" :class="{ selected: draft.minArea === area.min && draft.maxArea === area.max }" @tap="setArea(area.min, area.max)">
                {{ area.label }}
              </button>
            </view>
            <text class="group-title">其他房源</text>
            <view class="choice-grid">
              <button class="choice app-tap" :class="{ selected: draft.rentalMode === 'room' }" @tap="selectMode('room')">
                单间
              </button>
              <button class="choice app-tap" :class="{ selected: draft.rentalMode === 'short' }" @tap="selectMode('short')">
                民宿短租
              </button>
              <button class="choice app-tap" :class="{ selected: draft.propertyType === 'apartment' }" @tap="draft.propertyType = draft.propertyType === 'apartment' ? 'all' : 'apartment'">
                公寓
              </button>
              <button class="choice app-tap" :class="{ selected: draft.priceType === 'sale' }" @tap="selectSale">
                出售
              </button>
            </view>
          </view>
        </scroll-view>
      </view>
      <view v-else-if="panel === 'rent'" class="panel-content">
        <scroll-view scroll-y class="panel-scroll">
          <view class="panel-fields">
            <text class="group-title">快捷选择</text>
            <view class="choice-grid price-grid">
              <button v-for="price in dailyRent ? daily : monthly" :key="price.label" class="choice app-tap" :class="{ selected: draft.minPrice === price.min && draft.maxPrice === price.max }" @tap="setPrice(price.min, price.max)">
                {{ price.label }}
              </button>
            </view>
            <text class="group-title">自定义区间</text>
            <view class="price-inputs">
              <input v-model="draft.minPrice" class="price-input" type="digit" placeholder="最低价" aria-label="最低价格" :maxlength="13">
              <text>-</text>
              <input v-model="draft.maxPrice" class="price-input" type="digit" placeholder="最高价" aria-label="最高价格" :maxlength="13">
              <text>{{ dailyRent ? '元/天' : '元/月' }}</text>
            </view>
          </view>
        </scroll-view>
      </view>
      <view v-else-if="panel === 'more'" class="panel-content">
        <view class="panel-sidebar">
          <button v-for="tab in moreTabs" :key="tab" class="side-tab app-tap" :class="{ selected: moreTab === tab }" @tap="moreTab = tab">
            {{ tab }}
          </button>
        </view>
        <scroll-view scroll-y class="panel-scroll">
          <view class="panel-fields more-fields">
            <view v-if="moreTab === '楼层'" class="choice-grid">
              <button v-for="floor in floors" :key="floor.label" class="choice app-tap" :class="{ selected: draft.floorLevel === floor.value }" @tap="draft.floorLevel = floor.value">
                {{ floor.label }}
              </button>
            </view>
            <view v-else-if="moreTab === '亮点'" class="choice-grid">
              <button v-for="feature in PROPERTY_HIGHLIGHTS" :key="feature" class="choice app-tap" :class="{ selected: draft.highlights.includes(feature) }" :aria-pressed="draft.highlights.includes(feature)" @tap="toggleFeature(feature)">
                {{ feature }}
              </button>
            </view>
            <view v-else class="choice-grid">
              <button v-for="option in availability" :key="option.label" class="choice app-tap" :class="{ selected: draft.availableWithinDays === option.value }" @tap="draft.availableWithinDays = option.value">
                {{ option.label }}
              </button>
            </view>
          </view>
        </scroll-view>
      </view>
      <scroll-view v-else class="sort-options" scroll-y>
        <button v-for="sort in sorts" :key="sort.key" class="sort-option app-tap" :class="{ selected: draft.sort === sort.key }" role="radio" :aria-checked="draft.sort === sort.key" @tap="selectSort(sort.key)">
          <view class="radio-mark" />{{ sort.label }}
        </button>
      </scroll-view>
      <view v-if="panel !== 'sort'" class="panel-footer">
        <text v-if="error" class="filter-error" role="alert">{{ error }}</text>
        <view class="filter-actions">
          <button class="reset app-tap" @tap="reset">
            重置
          </button>
          <button class="confirm app-tap" @tap="confirm">
            确定{{ selectedCount ? ` (${selectedCount})` : '' }}
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.filter-overlay {
  position: fixed;
  z-index: 91;
  right: 0;
  bottom: var(--app-page-bottom-safe, calc(60px + env(safe-area-inset-bottom, 0px)));
  left: 0;
  max-width: 752px;
  margin: 0 auto;
  color: #111a2b;
  font-size: 14px;
  overscroll-behavior: contain;
}
.filter-mask {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  left: 0;
  background: rgba(0, 0, 0, 0.36);
}
.filter-panel {
  position: relative;
  display: flex;
  flex-direction: column;
  height: calc(100% - 28px);
  max-height: 856rpx;
  background: #f7f9fb;
}
@media (min-width: 417px) {
  .filter-panel {
    max-height: 476px;
  }
}
.panel-content {
  display: flex;
  flex: 1;
  min-height: 0;
}
.panel-sidebar {
  flex: 0 0 21.33%;
  background: #fff;
  border-right: 1px solid #eff2f6;
}
.side-tab,
.choice,
.sort-option {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 48px;
  padding: 0;
  border-radius: 0;
  background: #fff;
  color: #4b5b72;
  font-size: 14px;
  font-weight: 400;
  white-space: nowrap;
}
.side-tab.selected {
  background: #f7f9fb;
}
.side-tab.selected::before {
  position: absolute;
  left: 0;
  width: 2px;
  height: 16px;
  border-radius: 1px;
  background: #111a2b;
  content: '';
}
.panel-scroll {
  flex: 1;
  width: 0;
  height: 100%;
}
.panel-fields {
  padding: 12px 12px 22px;
}
.group-title {
  display: block;
  margin: 24px 2px 10px;
  font-size: 14px;
  font-weight: 700;
  line-height: 22px;
}
.group-title:first-child {
  margin-top: 0;
}
.choice-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}
.choice {
  height: 36px;
  border-radius: 6px;
}
.price-grid {
  gap: 6px;
}
.price-grid .choice,
.compact .choice {
  font-size: 13px;
}
.selected {
  color: #111a2b;
  font-weight: 700;
}
.price-inputs {
  display: flex;
  align-items: center;
  gap: 6px;
  color: #4b5b72;
  font-size: 13px;
}
.price-input {
  flex: 1;
  min-width: 0;
  height: 36px;
  border: 1px solid #dfe6ef;
  border-radius: 5px;
  background: white;
  text-align: center;
  font-size: 14px;
}
.panel-footer {
  padding: 8px 14px;
  border-top: 1px solid #eef2f6;
}
.filter-actions {
  display: flex;
  gap: 16px;
}
.filter-error {
  display: block;
  margin-bottom: 6px;
  color: var(--app-danger);
}
.filter-actions .reset,
.filter-actions .confirm {
  flex: 1;
  height: 40px;
  padding: 0;
  border-radius: 6px;
  font-size: 15px;
  line-height: 40px;
}
.reset {
  border: 1px solid #e3e5e7;
  background: white;
  color: #111a2b;
  font-weight: 400;
}
.confirm {
  background: #1a1a1a;
  color: white;
  font-weight: 700;
}
.sort-panel {
  max-height: 248px;
}
.sort-options {
  height: 100%;
}
.sort-option {
  justify-content: flex-start;
  gap: 10px;
  width: calc(100% - 24px);
  margin: 0 12px;
  padding: 0 12px;
  border-bottom: 1px solid #eff2f6;
  background: transparent;
  color: #111a2b;
  font-size: 15px;
}
.sort-option:first-child {
  margin-top: 4px;
}
.radio-mark {
  box-sizing: border-box;
  width: 20px;
  height: 20px;
  border: 1px solid #dfe6ef;
  border-radius: 50%;
}
.selected .radio-mark {
  border-color: #1a1a1a;
  background: #1a1a1a;
  box-shadow: inset 0 0 0 3px #f7f9fb;
}
@media (max-width: 350px) {
  .choice,
  .side-tab {
    font-size: 13px;
  }
  .compact .choice,
  .price-grid .choice {
    font-size: 12px;
  }
}
</style>
