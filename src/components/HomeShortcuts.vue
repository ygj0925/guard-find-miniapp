<script setup lang="ts">
import { ref } from 'vue'
import { rentalArt } from '@/utils/rentalArt'

const emit = defineEmits<{ select: [key: string], layout: [] }>()
const expanded = ref(false)
const services = [
  { key: 'map', label: '地图找房', icon: 'i-carbon-map', image: rentalArt.location },
  { key: 'recommended', label: '房源推荐', icon: 'i-carbon-star', image: rentalArt.building },
  { key: 'chat', label: '在线咨询', icon: 'i-carbon-chat', image: rentalArt.chat },
  { key: 'more', label: '更多服务', icon: 'i-carbon-apps', image: rentalArt.wanwan },
]
const failed = ref<string[]>([])
function choose(key: string) {
  if (key === 'more') {
    expanded.value = !expanded.value
    emit('layout')
  }
  else {
    emit('select', key)
  }
}
</script>

<template>
  <view class="home-services">
    <view class="shortcut-row service-row">
      <button v-for="entry in services" :key="entry.key" class="shortcut app-tap" :aria-expanded="entry.key === 'more' ? expanded : undefined" @tap="choose(entry.key)">
        <view class="shortcut-art">
          <image v-if="!failed.includes(entry.key)" :src="entry.image" mode="aspectFit" class="shortcut-icon" aria-hidden="true" @error="failed.push(entry.key)" />
          <view v-else :class="entry.icon" class="text-7 text-brand-blue" aria-hidden="true" />
        </view>
        <text>{{ entry.label }}</text>
      </button>
    </view>
    <view v-if="expanded" class="service-links">
      <button class="app-tap" @tap="emit('select', 'phone')">
        电话咨询
      </button>
      <button class="app-tap" @tap="emit('select', 'activities')">
        优惠活动
      </button>
      <button class="app-tap" @tap="emit('select', 'support')">
        客服中心
      </button>
    </view>
  </view>
</template>

<style scoped>
.shortcut-row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
  padding: 10px 8px 12px;
  border-radius: var(--app-card-radius);
  background: rgba(255, 255, 255, 0.65);
}
.shortcut {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  min-width: 0;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-ink-soft);
  font-size: 13px;
  line-height: 20px;
  white-space: nowrap;
}
.shortcut-art {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 55px;
  height: 52px;
}
.shortcut-icon {
  width: 100%;
  height: 100%;
  border-radius: 14px;
}
.service-links {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 12px;
  padding: 8px;
  border-radius: var(--app-card-radius);
  background: var(--app-surface);
}
.service-links button {
  min-height: 44px;
  padding: 4px;
  background: transparent;
  color: var(--app-ink-soft);
  font-size: 13px;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
