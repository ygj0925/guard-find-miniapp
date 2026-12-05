<script setup lang="ts">
import type { RentalArt } from '@/utils/rentalArt'
import { computed } from 'vue'
import { usePageHeaderLayout } from '@/hooks/usePageHeaderLayout'
import { rentalArt } from '@/utils/rentalArt'

const props = withDefaults(defineProps<{
  title: string
  subtitle?: string
  showBack?: boolean
  art?: RentalArt
  compactArtSrc?: string
  compact?: boolean
  overlayOnly?: boolean
}>(), { subtitle: '', showBack: true })

const { headerStyle } = usePageHeaderLayout()
const showHero = computed(() => !props.showBack && !props.overlayOnly)
const inlineArtSrc = computed(() => {
  if (props.compactArtSrc)
    return props.compactArtSrc
  if (props.art && (!props.subtitle || !props.showBack))
    return rentalArt[props.art]
  return ''
})

function goBack() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack()
    return
  }
  uni.switchTab({ url: '/pages/index/index' })
}
</script>

<template>
  <view class="wechat-header-shell" :style="headerStyle">
    <view v-if="showBack && !overlayOnly" class="wechat-header-spacer" />
    <view v-if="compact || (showBack && !overlayOnly)" class="wechat-header">
      <view class="wechat-header-row">
        <button v-if="showBack" class="wechat-header-back app-tap" aria-label="返回" @tap="goBack">
          <view class="i-carbon-arrow-left text-5" aria-hidden="true" />
        </button>
        <text class="wechat-header-title">{{ title }}</text>
        <image v-if="inlineArtSrc" class="wechat-inline-art" :src="inlineArtSrc" mode="aspectFit" aria-hidden="true" />
        <slot name="action" />
      </view>
    </view>
    <view v-if="showBack && subtitle && !overlayOnly" class="wechat-header-detail app-content">
      <text class="wechat-header-subtitle">{{ subtitle }}</text>
      <image v-if="art" class="wechat-detail-art" :src="rentalArt[art]" mode="aspectFit" aria-hidden="true" />
    </view>
    <view v-if="showHero" class="wechat-hero" :aria-hidden="compact">
      <view class="wechat-hero-inner app-content" :class="{ 'is-covered': compact }">
        <view class="wechat-hero-copy">
          <text class="wechat-hero-title">{{ title }}</text>
          <text v-if="subtitle" class="wechat-header-subtitle">{{ subtitle }}</text>
        </view>
        <image v-if="art" class="wechat-hero-art" :src="rentalArt[art]" mode="aspectFit" aria-hidden="true" />
      </view>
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
  border-bottom: 1px solid rgba(199, 220, 245, 0.64);
  background: #eaf3ff;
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
  display: flex;
  min-height: 45px;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-block: 3px;
}
.wechat-header-subtitle {
  display: block;
  color: var(--app-ink-soft);
  font-size: 13px;
  line-height: 1.5;
}
.wechat-detail-art {
  flex: 0 0 59px;
  width: 59px;
  height: 48px;
}
.wechat-inline-art {
  flex: 0 0 36px;
  width: 36px;
  height: 36px;
}
.wechat-hero {
  position: relative;
  padding-top: max(75rpx, var(--page-status-bar-height));
  background: var(
    --wechat-hero-background,
    radial-gradient(ellipse at 88% 20%, rgba(121, 184, 255, 0.35), transparent 46%),
    linear-gradient(151deg, #d8e8ff 4%, rgba(224, 237, 255, 0.52) 54%, rgba(224, 237, 255, 0) 100%)
  );
}
.wechat-hero-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: var(--wechat-hero-height, 104px);
  padding-bottom: 10px;
}
.wechat-hero-inner.is-covered {
  visibility: hidden;
}
.wechat-hero-copy {
  flex: 1;
  min-width: 0;
}
.wechat-hero-title {
  display: block;
  margin-bottom: 5px;
  color: var(--app-ink);
  font-size: clamp(22px, 43rpx, 32px);
  font-weight: 750;
  line-height: 1.23;
}
.wechat-hero-art {
  align-self: flex-end;
  flex: 0 0 98px;
  width: 98px;
  height: 68px;
}
</style>
