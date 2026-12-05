<script setup lang="ts">
import type { CustomTabBarItem } from './types'
import { computed } from 'vue'
import { getI18nText } from './i18n'
import { tabbarStore } from './store'

const props = defineProps<{
  item: CustomTabBarItem
  index: number
  isBulge?: boolean
}>()

const showBackToTop = computed(() => !props.isBulge && tabbarStore.isBackToTopPath(props.item.pagePath))
const displayText = computed(() => showBackToTop.value ? '回顶部' : getI18nText(props.item.text))

function getIconByIndex(index: number, item: CustomTabBarItem) {
  if (!item.iconActive) {
    return item.icon
  }
  return tabbarStore.curIdx === index ? item.iconActive : item.icon
}
</script>

<template>
  <view class="tabbar-item relative flex flex-col items-center justify-center">
    <template v-if="item.iconType === 'uiLib'" />

    <template v-if="showBackToTop || item.iconType === 'unocss' || item.iconType === 'iconfont'">
      <view class="leading-none" :class="[showBackToTop ? 'i-carbon-up-to-top' : getIconByIndex(index, item), isBulge ? 'text-7xl' : 'text-xl']" />
    </template>

    <template v-else-if="item.iconType === 'image'">
      <image :src="getIconByIndex(index, item)" mode="aspectFit" :class="isBulge ? 'h-116px w-116px' : 'h-24px w-24px'" aria-hidden="true" />
    </template>

    <view v-if="!isBulge" class="mt-0.5 text-xs">
      {{ displayText }}
    </view>
    <view v-if="item.badge === 'dot'" class="tabbar-badge tabbar-badge-dot" aria-hidden="true" />
    <view v-else-if="item.badge && item.badge > 0" class="tabbar-badge" aria-hidden="true">
      {{ item.badge > 99 ? '99+' : item.badge }}
    </view>
  </view>
</template>

<style scoped>
.tabbar-item {
  min-width: 64px;
  min-height: 46px;
  padding: 2px 12px;
}
.tabbar-badge {
  position: absolute;
  top: 1px;
  left: calc(50% + 7px);
  box-sizing: border-box;
  min-width: 17px;
  height: 17px;
  padding: 0 4px;
  border-radius: 100px;
  background: #d84655;
  color: white;
  font-size: 11px;
  line-height: 17px;
  text-align: center;
  white-space: nowrap;
  pointer-events: none;
}
.tabbar-badge-dot {
  min-width: 7px;
  height: 7px;
  padding: 0;
}
</style>
