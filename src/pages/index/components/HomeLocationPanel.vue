<script setup lang="ts">
import type { RegionNode } from '@/api/property'
import type { PropertyFilterDraft } from '@/utils/propertyFilters'
import { computed, ref, watch } from 'vue'
import { districtGroups, shanghaiMetro } from '@/utils/homeLocations'

// #ifdef MP-WEIXIN
defineOptions({ options: { virtualHost: true } })
// #endif

const props = defineProps<{
  modelValue: PropertyFilterDraft
  regions: RegionNode[]
}>()
const emit = defineEmits<{
  'update:modelValue': [value: PropertyFilterDraft]
  'city': []
}>()

const byMetro = ref(Boolean(props.modelValue.metroLine))
const city = computed(() => {
  const name = props.modelValue.city.trim()
  return !name || name === '上海' ? '上海市' : name
})
const cityLabel = computed(() => city.value.replace(/市$/, ''))
const groups = computed(() => {
  if (byMetro.value)
    return city.value === '上海市' ? shanghaiMetro : []
  return districtGroups(city.value, props.regions)
})
const selectedGroup = computed(() => byMetro.value ? props.modelValue.metroLine : props.modelValue.district)
const selectedOption = computed(() => byMetro.value ? props.modelValue.metroStation : props.modelValue.neighborhood)
// 全国搜索只预览首个区域或线路，用户选择后才应用城市条件。
const activeIndex = computed(() => Math.max(0, groups.value.findIndex(group => group.name === selectedGroup.value)))
const activeGroup = computed(() => groups.value[activeIndex.value])
const initialGroup = ref('')
const initialOption = ref('')

watch(city, () => {
  byMetro.value = Boolean(props.modelValue.metroLine)
})

// Restore a saved selection on open without moving the row being tapped.
watch([city, byMetro], () => {
  initialGroup.value = `location-group-${activeIndex.value}`
  const optionIndex = activeGroup.value?.options.indexOf(selectedOption.value) ?? -1
  initialOption.value = `location-option-${Math.max(0, optionIndex)}`
}, { immediate: true })

function selectLocation(name: string, option = '') {
  if (name !== activeGroup.value?.name)
    initialOption.value = 'location-option-0'
  if (name === selectedGroup.value && option === selectedOption.value)
    option = ''
  emit('update:modelValue', {
    ...props.modelValue,
    city: city.value,
    district: byMetro.value ? '' : name,
    neighborhood: byMetro.value ? '' : option,
    metroLine: byMetro.value ? name : '',
    metroStation: byMetro.value ? option : '',
  })
}
</script>

<template>
  <view class="location-panel">
    <view class="location-tabs">
      <button class="location-row location-tab" :class="{ 'is-active': !byMetro }" :aria-pressed="!byMetro" @tap="byMetro = false">
        区域
      </button>
      <button class="location-row location-tab" :class="{ 'is-active': byMetro }" :aria-pressed="byMetro" @tap="byMetro = true">
        地铁
      </button>
      <button class="location-row location-city" aria-label="切换城市" @tap="emit('city')">
        <text>城市</text>
        <text class="location-city-name truncate">{{ cityLabel }}</text>
      </button>
    </view>
    <template v-if="activeGroup">
      <scroll-view :key="byMetro ? 'metro' : 'district'" class="location-column location-groups" scroll-y :show-scrollbar="false" :scroll-into-view="initialGroup">
        <button
          v-for="(group, index) in groups"
          :id="`location-group-${index}`"
          :key="group.name"
          class="location-row location-group"
          :class="{ 'is-active': index === activeIndex }"
          :aria-pressed="group.name === selectedGroup"
          @tap="selectLocation(group.name)"
        >
          <view v-if="group.color" class="metro-color" :style="{ backgroundColor: group.color }" aria-hidden="true" />
          <text>{{ group.name }}</text>
        </button>
      </scroll-view>
      <scroll-view :key="activeGroup.name" class="location-column location-options" scroll-y :show-scrollbar="false" :scroll-into-view="initialOption">
        <button
          v-for="(option, index) in activeGroup.options"
          :id="`location-option-${index}`"
          :key="option"
          class="location-row location-option"
          :class="{ 'is-active': selectedGroup === activeGroup.name && selectedOption === option }"
          :aria-pressed="selectedGroup === activeGroup.name && selectedOption === option"
          @tap="selectLocation(activeGroup.name, option)"
        >
          {{ option }}
        </button>
        <button v-if="!activeGroup.options.length" class="location-row location-option" :class="{ 'is-active': selectedGroup === activeGroup.name }" @tap="selectLocation(activeGroup.name)">
          全{{ activeGroup.name }}
        </button>
      </scroll-view>
    </template>
    <view v-else class="location-empty">
      {{ byMetro ? '地铁筛选目前仅支持上海' : '当前城市暂无可选区域' }}
    </view>
  </view>
</template>

<style scoped>
.location-panel {
  display: flex;
  width: 100%;
  height: 100%;
  min-height: 0;
  background: #fff;
}
.location-tabs,
.location-column {
  min-width: 0;
  height: 100%;
}
.location-tabs {
  flex: 0 0 21.33%;
}
.location-groups {
  flex: 0 0 26.66%;
}
.location-options {
  flex: 1;
  background: #f7f9fb;
}
.location-row {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  min-height: 48px;
  margin: 0;
  padding: 5px 10px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: #172239;
  font-size: 14px;
  font-weight: 400;
  line-height: 20px;
  text-align: center;
}
.location-row::after {
  border: 0;
}
.location-tab,
.location-city {
  position: relative;
}
.location-row.is-active {
  background: #f7f9fb;
  font-weight: 600;
}
.location-tab.is-active::before {
  position: absolute;
  left: 0;
  width: 3px;
  height: 18px;
  border-radius: 0 2px 2px 0;
  background: #172239;
  content: '';
}
.location-city {
  flex-direction: column;
}
.location-city-name {
  max-width: 100%;
  color: #627088;
  font-size: 12px;
  line-height: 16px;
}
.location-group {
  gap: 4px;
  padding: 5px 3px;
}
.metro-color {
  flex: none;
  width: 3px;
  height: 16px;
  border-radius: 2px;
}
.location-empty {
  flex: 1;
  padding: 16px;
  color: #627088;
  font-size: 14px;
}
</style>
