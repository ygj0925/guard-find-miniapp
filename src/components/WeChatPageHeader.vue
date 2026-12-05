<script setup lang="ts">
import type { RentalArt } from '@/utils/rentalArt'
import { computed, inject } from 'vue'
import { usePageHeaderLayout } from '@/hooks/usePageHeaderLayout'
import { pageHeaderScrolledKey } from '@/hooks/usePageHeaderScroll'
import { rentalArt } from '@/utils/rentalArt'

const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  showBack?: boolean
  art?: RentalArt
  artSrc?: string
  scrolled?: boolean
  closeOnBack?: boolean
}>(), { showBack: true, scrolled: undefined })

const emit = defineEmits<{ close: [] }>()
const { headerStyle } = usePageHeaderLayout()
const pageScrolled = inject(pageHeaderScrolledKey, undefined)
const scrolled = computed(() => props.scrolled ?? pageScrolled?.value ?? false)
const inlineArtSrc = computed(() => props.artSrc || (props.art && rentalArt[props.art]))

function goBack() {
  if (props.closeOnBack) {
    emit('close')
    return
  }
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
    return
  }
  uni.switchTab({ url: '/pages/index/index' })
}
</script>

<template>
  <view class="wechat-header-shell" :style="headerStyle">
    <view class="wechat-header-spacer" />
    <view class="wechat-header" :class="scrolled ? 'is-translucent' : 'is-transparent'">
      <view class="wechat-header-row">
        <button v-if="showBack" class="wechat-header-back app-tap" :aria-label="closeOnBack ? '关闭' : '返回'" @tap="goBack">
          <view class="i-carbon-arrow-left text-5" aria-hidden="true" />
        </button>
        <text class="wechat-header-title">{{ title }}</text>
        <image v-if="inlineArtSrc" class="wechat-inline-art" :src="inlineArtSrc" mode="aspectFit" aria-hidden="true" />
        <slot name="action" />
      </view>
    </view>
    <view v-if="subtitle" class="wechat-header-detail app-content">
      <text class="wechat-header-subtitle">{{ subtitle }}</text>
    </view>
  </view>
</template>

<style scoped>
.wechat-header-shell {
  --page-header-height: calc(var(--page-status-bar-height) + var(--page-nav-height));
}
.wechat-header-spacer {
  height: var(--page-header-height);
}
.wechat-header {
  position: fixed;
  inset: 0 0 auto;
  z-index: 1000;
  box-sizing: border-box;
  height: var(--page-header-height);
  padding-top: var(--page-status-bar-height);
  border-bottom: 1px solid transparent;
  background-color: transparent;
}
.wechat-header.is-translucent {
  border-bottom-color: rgba(199, 220, 245, 0.64);
  background-color: rgba(234, 243, 255, 0.35);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}
.wechat-header-row {
  display: flex;
  align-items: center;
  gap: 5px;
  box-sizing: border-box;
  max-width: 860px;
  height: var(--page-nav-height);
  margin: 0 auto;
  padding: 0 16px;
  /* #ifdef MP-WEIXIN */
  padding-right: var(--page-capsule-space);
  /* #endif */
}
.wechat-header-back {
  display: flex;
  flex: 0 0 44px;
  align-items: center;
  justify-content: center;
  height: 44px;
  margin: 0 0 0 -8px;
  padding: 0;
  border: 0;
  border-radius: var(--app-button-radius);
  background: transparent;
  color: var(--app-ink);
}
.wechat-header-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--app-ink);
  font-size: 18px;
  font-weight: 750;
  line-height: 26px;
}
.wechat-header-detail {
  position: relative;
  padding-block: 5px 10px;
}
.wechat-header-subtitle {
  display: block;
  color: var(--app-ink-soft);
  font-size: 13px;
  line-height: 1.5;
}
.wechat-inline-art {
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
}
</style>
