<script setup lang="ts">
import { onPageScroll, onUnload } from '@dcloudio/uni-app'
import { ref } from 'vue'
import { wechatMiniappLogin } from '@/api/login'
import { acceptPolicy, fetchOpsSettings } from '@/api/operations'
import WeChatPageHeader from '@/components/WeChatPageHeader.vue'
import { useCompactPageHeader, usePageHeaderLayout } from '@/hooks/usePageHeaderLayout'
import { useTokenStore } from '@/store/token'
import { rentalArt } from '@/utils/rentalArt'

definePage({
  excludeLoginPath: true,
  style: {
    navigationStyle: 'custom',
    navigationBarTitleText: '手机号快捷登录',
    backgroundColor: '#e9f2ff',
  },
})

const { headerStyle } = usePageHeaderLayout()
const { compact: compactHeader, updateCompact } = useCompactPageHeader()
onPageScroll(updateCompact)
const tokenStore = useTokenStore()
const loading = ref(false)
const agreed = ref(false)
const error = ref('')
let active = true
onUnload(() => {
  active = false
})

function skipLogin() {
  uni.switchTab({ url: '/pages/index/index' })
}

function openAgreement(type: 'user' | 'privacy') {
  if (!loading.value)
    uni.navigateTo({ url: `/pages/agreement/index?type=${type}` })
}

function toggleAgreement() {
  agreed.value = !agreed.value
  error.value = ''
}

function prepareLogin() {
  if (!agreed.value) {
    error.value = '请先阅读并勾选用户协议与隐私政策。'
    return
  }
  // #ifndef MP-WEIXIN
  error.value = '请在微信小程序中授权手机号登录。'
  // #endif
}

function requestSessionCode() {
  return new Promise<string>((resolve, reject) => {
    uni.login({
      provider: 'weixin',
      success: ({ code }) => code ? resolve(code) : reject(new Error('微信未返回登录凭证，请重试')),
      fail: () => reject(new Error('获取微信登录凭证失败，请重试')),
    })
  })
}

async function loginWithPhone(event: { detail?: { code?: string } }) {
  if (!agreed.value || loading.value)
    return
  const phoneCode = event.detail?.code
  if (!phoneCode) {
    error.value = '手机号未授权，请重新点击授权。'
    return
  }
  loading.value = true
  error.value = ''
  try {
    const [code, policy] = await Promise.all([requestSessionCode(), fetchOpsSettings()])
    if (!active)
      return
    const session = await wechatMiniappLogin(code, phoneCode)
    if (!active)
      return
    if (policy.policiesPublished)
      await acceptPolicy(policy.policyVersion, session.token)
    if (!active)
      return
    tokenStore.setTokenInfo(session)
    uni.showToast({ title: '登录成功', icon: 'success' })
    if (getCurrentPages().length > 1)
      uni.navigateBack({ fail: skipLogin })
    else
      skipLogin()
  }
  catch (failure) {
    if (active)
      error.value = failure instanceof Error ? failure.message : '登录失败，请稍后再试。'
  }
  finally {
    loading.value = false
  }
}
</script>

<template>
  <view class="login-page app-page" :style="headerStyle">
    <WeChatPageHeader title="手机号快捷登录" art="wanwan" :show-back="false" :compact="compactHeader" overlay-only />
    <view class="login-inner">
      <text class="login-brand">泊之湾</text>
      <image class="login-mascot" :src="rentalArt.wanwan" mode="aspectFit" aria-hidden="true" />
      <view class="login-copy">
        <text class="login-title">手机号快捷登录</text>
        <text class="login-subtitle">授权微信手机号，登录泊之湾</text>
      </view>

      <!-- #ifdef MP-WEIXIN -->
      <button
        class="app-tap login-submit"
        :open-type="agreed ? 'getPhoneNumber' : undefined"
        :disabled="loading"
        :loading="loading"
        @tap="prepareLogin"
        @getphonenumber="loginWithPhone"
      >
        {{ loading ? '正在登录…' : '授权手机号登录' }}
        <view v-if="!loading" class="i-carbon-arrow-right h-5 w-5 shrink-0" aria-hidden="true" />
      </button>
      <!-- #endif -->
      <!-- #ifndef MP-WEIXIN -->
      <button class="app-tap login-submit" @tap="prepareLogin">
        授权手机号登录
      </button>
      <!-- #endif -->

      <view class="login-agreement">
        <button
          class="app-tap agreement-check"
          role="checkbox"
          :aria-checked="agreed"
          :disabled="loading"
          aria-label="我已阅读并同意用户协议和隐私政策"
          @tap="toggleAgreement"
        >
          <view class="h-5 w-5" :class="agreed ? 'i-carbon-checkbox-checked-filled' : 'i-carbon-checkbox'" />
        </button>
        <view>
          <text>我已阅读并同意</text>
          <text class="agreement-link" @tap="openAgreement('user')">《用户协议》</text>
          <text>和</text>
          <text class="agreement-link" @tap="openAgreement('privacy')">《隐私政策》</text>
        </view>
      </view>
      <text v-if="error" class="login-error" role="alert">{{ error }}</text>
      <button class="app-tap login-guest" :disabled="loading" @tap="skipLogin">
        暂不登录
        <view class="i-carbon-arrow-right h-4 w-4" aria-hidden="true" />
      </button>
    </view>
  </view>
</template>

<style scoped>
.login-page {
  min-height: var(--app-viewport-height);
  padding: max(74rpx, var(--page-status-bar-height)) 36rpx calc(48rpx + env(safe-area-inset-bottom));
}
.login-inner {
  max-width: 460px;
  margin: 0 auto;
}
.login-brand {
  display: block;
  font-size: 34rpx;
  font-weight: 750;
  line-height: 48rpx;
}
.login-mascot {
  display: block;
  width: 360rpx;
  max-width: 100%;
  height: 352rpx;
  margin: 30rpx auto 13rpx;
}
.login-title {
  display: block;
  color: var(--app-ink);
  font-size: 48rpx;
  font-weight: 750;
  line-height: 1.22;
}
.login-subtitle {
  display: block;
  margin-top: 12rpx;
  color: var(--app-ink-soft);
  font-size: 27rpx;
  line-height: 1.5;
}
.login-submit {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  min-height: 50px;
  gap: 12rpx;
  margin: 46rpx 0 0;
  padding: 12rpx 20rpx;
  border: 0;
  border-radius: 100rpx;
  background: var(--app-brand-hero);
  color: #fff;
  font-size: max(15px, 28rpx);
  font-weight: 700;
  white-space: nowrap;
}
.login-agreement {
  display: flex;
  align-items: center;
  gap: 4rpx;
  margin-top: 18rpx;
  color: var(--app-ink-soft);
  font-size: max(12px, 22rpx);
  line-height: 1.65;
}
.agreement-check {
  display: flex;
  flex: 0 0 44px;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--app-brand-blue);
}
.agreement-link {
  color: var(--app-brand-blue);
  font-weight: 600;
}
.login-error {
  display: block;
  margin: 8rpx 6rpx 0;
  color: #a82b3e;
  font-size: 13px;
  line-height: 1.5;
}
.login-guest {
  display: inline-flex;
  align-items: center;
  gap: 7rpx;
  min-height: 44px;
  margin: 24rpx 0 0;
  padding: 0 5rpx;
  border: 0;
  background: transparent;
  color: var(--app-ink-soft);
  font-size: 14px;
}
</style>
