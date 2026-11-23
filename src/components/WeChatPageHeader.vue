<script setup lang="ts">
import { usePageHeaderLayout } from '@/hooks/usePageHeaderLayout'

withDefaults(defineProps<{
  title: string
  subtitle?: string
  showBack?: boolean
}>(), { subtitle: '', showBack: true })

const { headerStyle } = usePageHeaderLayout()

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
    <view class="wechat-header-spacer" />
    <view class="wechat-header">
      <view class="wechat-header-row">
        <button v-if="showBack" class="wechat-header-back app-tap" aria-label="返回" @tap="goBack">
          <view class="i-carbon-arrow-left text-5" aria-hidden="true" />
        </button>
        <text class="wechat-header-title">{{ title }}</text>
      </view>
    </view>
    <text v-if="subtitle" class="wechat-header-subtitle app-content">{{ subtitle }}</text>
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
  padding-top: var(--page-status-bar-height);
  height: var(--page-header-height);
  background: var(--app-header-surface);
  border-bottom: 1px solid var(--app-border);
}
.wechat-header-row {
  display: flex;
  align-items: center;
  gap: 4px;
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
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 44px;
  height: 44px;
  margin-left: -8px;
  padding: 0;
  border: 0;
  border-radius: var(--app-button-radius);
  background: transparent;
  color: var(--app-ink);
}
.wechat-header-title {
  min-width: 0;
  overflow: hidden;
  color: var(--app-ink);
  font-size: 18px;
  font-weight: 700;
  line-height: 26px;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.wechat-header-subtitle {
  display: block;
  padding-top: 12px;
  color: var(--app-ink-soft);
  font-size: 13px;
  line-height: 22px;
}
</style>
