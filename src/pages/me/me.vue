<script setup lang="ts">
import type { IUserInfoRes } from '@/api/types/login'
import { onHide, onPageScroll, onShow, onUnload } from '@dcloudio/uni-app'
import { ref, watch } from 'vue'
import { getUserInfo, logout } from '@/api/login'
import WeChatPageHeader from '@/components/WeChatPageHeader.vue'
import { useCompactPageHeader } from '@/hooks/usePageHeaderLayout'
import { useTokenStore } from '@/store/token'
import { useUserStore } from '@/store/user'
import { refreshMessageBadge, setMessageBadge } from '@/utils/messageBadge'
import { toLoginPage } from '@/utils/toLoginPage'

definePage({
  style: {
    navigationStyle: 'custom',
    navigationBarTitleText: '我的',
    backgroundColor: '#F2F6FF',
  },
})

const userStore = useUserStore()
const appName = import.meta.env.VITE_APP_TITLE
const tokenStore = useTokenStore()
const { compact: compactHeader, updateCompact } = useCompactPageHeader(16)
onPageScroll(updateCompact)
const profile = ref<IUserInfoRes | null>(null)
const failedAvatar = ref('')
const iconBaseUrl = 'https://xbzw-web.oss-cn-shanghai.aliyuncs.com/assats/home/512x512'
const accountArtUrl = `${iconBaseUrl}/exec-d9021c42-01b9-4605-a2d3-379523cb6246.png?x-oss-process=image/resize,w_384`
const shortcuts = [
  { label: '我的收藏', icon: '02_我的收藏', open: () => openPrivate('/pages/property/personal?kind=favorites') },
  { label: '浏览记录', icon: '03_浏览记录', open: () => openPrivate('/pages/property/personal?kind=history') },
  { label: '看房预约', icon: '04_看房预约', open: () => uni.switchTab({ url: '/pages/property/bookings' }) },
  { label: '消息通知', icon: '05_消息通知', open: () => uni.switchTab({ url: '/pages/message/index' }) },
]
const services = [
  { label: '我的租约', description: '合同签署 · 续租申请 · 临期提醒', icon: '06_我的租约', open: () => openPrivate('/pages/property/leases') },
  { label: '业务通知', description: '重要消息 · 业务进展 · 系统提醒', icon: '07_业务通知', open: () => openPrivate('/pages/message/notices') },
  { label: '联系公寓管家', description: '在线咨询 · 问题反馈 · 服务支持', icon: '08_联系公寓管家', open: goSupport },
]
const features = [
  { label: '我的房源', icon: '09_我的房源', open: openMyListings },
  { label: '我的账单', icon: '01_我的账单', open: () => openPrivate('/pages/property/leases?view=bills') },
  { label: '优惠券', icon: '02_优惠券', open: () => uni.showToast({ title: '优惠券暂未开放', icon: 'none' }) },
  { label: '活动中心', icon: '03_活动中心', open: () => uni.navigateTo({ url: '/pages/property/activities' }) },
  { label: '个人资料', icon: '04_个人资料', open: () => openPrivate('/pages/me/profile') },
  { label: '安全设置', icon: '05_安全设置', open: openSecurity },
  { label: '系统设置', icon: '06_系统设置', open: openSettings },
  { label: '帮助中心', icon: '07_帮助中心', open: () => uni.navigateTo({ url: '/pages/message/support' }) },
  { label: '意见反馈', icon: '08_意见反馈', open: goSupport },
  { label: '关于我们', icon: '09_关于我们', open: openAbout },
]

let version = 0
onHide(() => {
  version++
})
onUnload(() => {
  version++
})
watch(() => tokenStore.validToken, () => {
  version++
  profile.value = null
  failedAvatar.value = ''
}, { flush: 'sync' })

onShow(() => {
  tokenStore.updateNowTime()
  const current = ++version
  void refreshMessageBadge()
  if (!tokenStore.hasLogin) {
    profile.value = null
    return
  }
  const accessToken = tokenStore.validToken
  getUserInfo()
    .then((info) => {
      if (current !== version || !tokenStore.updateNowTime().hasLogin || accessToken !== tokenStore.validToken)
        return
      profile.value = info
      userStore.setUserInfo(info)
    })
    .catch(() => {})
})

function requireLogin(): boolean {
  tokenStore.updateNowTime()
  if (tokenStore.hasLogin)
    return true
  toLoginPage()
  return false
}

function iconUrl(name: string) {
  return `${iconBaseUrl}/${encodeURIComponent(name)}.png`
}

function openPrivate(url: string) {
  if (requireLogin())
    uni.navigateTo({ url })
}

function openMyListings() {
  if (!requireLogin())
    return
  if (profile.value?.isPropertyManager === false) {
    uni.showToast({ title: '该功能仅向公寓管家开放', icon: 'none' })
    return
  }
  uni.navigateTo({ url: '/pages/property/personal?kind=mine' })
}

function goSupport() {
  openPrivate('/pages/message/chat?mode=support')
}

function openSettings() {
  uni.showActionSheet({
    itemList: ['用户协议', '隐私政策'],
    success: ({ tapIndex }) => {
      uni.navigateTo({ url: `/pages/agreement/index?type=${tapIndex === 0 ? 'user' : 'privacy'}` })
    },
  })
}

function openSecurity() {
  if (!requireLogin())
    return
  uni.showActionSheet({
    itemList: ['隐私政策', '退出登录'],
    success: ({ tapIndex }) => {
      if (tapIndex === 0)
        uni.navigateTo({ url: '/pages/agreement/index?type=privacy' })
      else
        onLogout()
    },
  })
}

function openAbout() {
  uni.showModal({
    title: appName || '泊之湾',
    content: '找房、预约看房，管理租约与签约资料。',
    showCancel: false,
  })
}

function onLogout() {
  uni.showModal({
    title: '退出登录',
    content: '退出后仍可浏览房源，收藏、预约和消息服务需重新登录。',
    confirmText: '退出登录',
    cancelText: '继续使用',
    confirmColor: '#3569DF',
    success: async (res) => {
      if (!res.confirm)
        return
      try {
        await logout()
      }
      catch {}
      version++
      tokenStore.clearLoginState()
      userStore.clearUserInfo()
      profile.value = null
      setMessageBadge(0)
      uni.showToast({ title: '已退出', icon: 'none' })
    },
  })
}
</script>

<template>
  <view class="profile-page app-tab-page">
    <view class="profile-background" aria-hidden="true" />
    <WeChatPageHeader
      title="我的"
      subtitle="管理收藏、租约与签约资料"
      :show-back="false"
      :compact="compactHeader"
      :compact-art-src="iconUrl('01_用户头像')"
    />
    <view class="profile-content">
      <view class="profile-card">
        <view class="profile-account">
          <view class="profile-avatar">
            <image
              v-if="tokenStore.hasLogin && profile?.avatar && profile.avatar !== failedAvatar"
              :src="profile.avatar"
              mode="aspectFill"
              aria-hidden="true"
              @error="failedAvatar = profile.avatar"
            />
            <image v-else :src="iconUrl('01_用户头像')" mode="aspectFit" aria-hidden="true" />
          </view>
          <view class="profile-account-copy">
            <text class="profile-account-name">
              {{ tokenStore.hasLogin ? (profile?.nickname || '已登录用户') : '未登录' }}
            </text>
            <text class="profile-account-hint">
              {{ tokenStore.hasLogin ? '管理个人资料与专属服务' : '登录后使用更多专属服务' }}
            </text>
            <button
              class="app-tap profile-account-button"
              :aria-label="tokenStore.hasLogin ? '编辑昵称和头像' : '登录账号'"
              @tap="openPrivate('/pages/me/profile')"
            >
              <view class="profile-account-pill">
                <text>{{ tokenStore.hasLogin ? '编辑资料' : '登录账号' }}</text>
                <view class="i-carbon-arrow-right profile-account-arrow" aria-hidden="true" />
              </view>
            </button>
          </view>
          <image class="profile-account-art" :src="accountArtUrl" mode="aspectFit" aria-hidden="true" />
        </view>
        <view class="profile-shortcuts">
          <button
            v-for="entry in shortcuts"
            :key="entry.label"
            class="app-tap profile-tile profile-shortcut"
            :aria-label="entry.label"
            @tap="entry.open"
          >
            <image class="profile-shortcut-icon" :src="iconUrl(entry.icon)" mode="aspectFit" aria-hidden="true" />
            <text>{{ entry.label }}</text>
          </button>
        </view>
      </view>

      <view class="profile-section">
        <text class="profile-section-title">我的服务</text>
        <view class="profile-surface profile-services">
          <button
            v-for="entry in services"
            :key="entry.label"
            class="app-tap profile-service"
            :aria-label="entry.label"
            @tap="entry.open"
          >
            <image class="profile-service-icon" :src="iconUrl(entry.icon)" mode="aspectFit" aria-hidden="true" />
            <view class="profile-service-copy">
              <text class="profile-service-name">{{ entry.label }}</text>
              <text class="profile-service-description">{{ entry.description }}</text>
            </view>
            <view class="i-carbon-chevron-right profile-service-arrow" aria-hidden="true" />
          </button>
        </view>
      </view>

      <view class="profile-section">
        <text class="profile-section-title">更多功能</text>
        <view class="profile-surface profile-features">
          <button
            v-for="entry in features"
            :key="entry.label"
            class="app-tap profile-tile profile-feature"
            :aria-label="entry.label"
            @tap="entry.open"
          >
            <image class="profile-feature-icon" :src="iconUrl(entry.icon)" mode="aspectFit" aria-hidden="true" />
            <text>{{ entry.label }}</text>
          </button>
        </view>
      </view>
    </view>
  </view>
</template>

<style scoped>
.profile-page {
  --wechat-hero-background: transparent;
  --wechat-hero-height: 84px;
  --profile-ink: #0b1e50;
  --profile-muted: #425678;
  --profile-divider: #d6e1f7;
  --profile-surface: rgba(255, 255, 255, 0.73);
  position: relative;
  overflow-x: hidden;
  padding-bottom: calc(var(--app-page-bottom-safe) + 60rpx);
  background: var(--app-rental-background);
  color: var(--profile-ink);
}
.profile-background {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 0;
  width: 100%;
  height: 100%;
  background: url('https://xbzw-web.oss-cn-shanghai.aliyuncs.com/assats/home/%E7%AC%AC%E4%B8%80%E6%89%B9_%E9%A1%B5%E9%9D%A2%E8%83%8C%E6%99%AF_512x910.png')
    center top / 100% auto no-repeat;
  pointer-events: none;
}
.profile-content {
  position: relative;
  z-index: 1;
  box-sizing: border-box;
  max-width: 640px;
  margin: 0 auto;
  padding: 0 23rpx;
}
.profile-card,
.profile-surface {
  overflow: hidden;
  border-radius: 30rpx;
}
.profile-card {
  padding: 10rpx 11rpx 8rpx;
  border: 1px solid rgba(255, 255, 255, 0.55);
  background: linear-gradient(
    124deg,
    rgba(255, 255, 255, 0.74),
    rgba(221, 235, 255, 0.47) 70%,
    rgba(237, 245, 255, 0.77)
  );
}
.profile-account {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 18rpx;
  box-sizing: border-box;
  min-height: 183rpx;
  padding: 10rpx 15rpx 2rpx;
}
.profile-avatar {
  display: flex;
  flex: 0 0 121rpx;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  height: 121rpx;
  overflow: hidden;
  border: 3rpx solid #fff;
  border-radius: 50%;
  background: radial-gradient(circle at 45% 35%, #fdfdff 20%, #dce9ff 100%);
  box-shadow: 0 5rpx 15rpx rgba(50, 103, 187, 0.1);
}
.profile-avatar image {
  width: 100%;
  height: 100%;
}
.profile-account-copy {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  margin: 13rpx 175rpx 0 0;
}
.profile-account-name {
  display: block;
  overflow: hidden;
  font-size: 35rpx;
  font-weight: 750;
  line-height: 1.18;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.profile-account-hint {
  display: block;
  margin-top: 7rpx;
  color: var(--profile-muted);
  font-size: max(11px, 21rpx);
  line-height: 1.35;
}
.profile-account-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  margin: -5rpx 0 0;
  padding: 0;
  border: 0;
  background: transparent;
  line-height: 1.2;
}
.profile-account-pill {
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: 195rpx;
  min-height: 51rpx;
  padding: 0 16rpx;
  gap: 10rpx;
  border-radius: 100rpx;
  background: linear-gradient(165deg, #49adfa, #1263f3 64%, #0549e8);
  color: white;
  font-size: max(13px, 22rpx);
  font-weight: 650;
  box-shadow: 0 6rpx 12rpx rgba(20, 92, 218, 0.18);
  white-space: nowrap;
}
.profile-account-arrow {
  width: 25rpx;
  height: 25rpx;
}
.profile-account-art {
  position: absolute;
  top: -4rpx;
  right: 7rpx;
  width: 207rpx;
  height: 190rpx;
  pointer-events: none;
}
.profile-surface,
.profile-shortcuts {
  background: var(--profile-surface);
}
.profile-shortcuts,
.profile-features {
  display: grid;
}
.profile-shortcuts {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  padding: 7rpx 0 10rpx;
  border-radius: 23rpx;
}
.profile-tile,
.profile-service {
  margin: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: inherit;
}
.profile-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
  gap: 4rpx;
  padding: 6rpx 2rpx;
  font-weight: 500;
  line-height: 1.4;
}
.profile-shortcut {
  position: relative;
  min-height: 124rpx;
  font-size: max(12px, 21rpx);
}
.profile-shortcut + .profile-shortcut {
  background-image: linear-gradient(var(--profile-divider), var(--profile-divider));
  background-position: left center;
  background-size: 1px 72%;
  background-repeat: no-repeat;
}
.profile-shortcut-icon {
  width: 78rpx;
  height: 78rpx;
  transform: scale(1.46);
}
.profile-section {
  margin-top: 30rpx;
}
.profile-section-title {
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-bottom: 13rpx;
  font-size: 32rpx;
  font-weight: 750;
  line-height: 1.25;
}
.profile-section-title::before {
  width: 10rpx;
  height: 30rpx;
  border-radius: 8rpx;
  background: linear-gradient(180deg, #43a0ff, #0050f6);
  content: '';
}
.profile-services {
  padding: 4rpx 29rpx;
}
.profile-service {
  display: flex;
  align-items: center;
  box-sizing: border-box;
  width: 100%;
  min-height: 93rpx;
  gap: 21rpx;
  padding: 5rpx 0;
  text-align: left;
  white-space: normal;
}
.profile-service + .profile-service {
  border-top: 1px solid var(--profile-divider);
}
.profile-service-icon {
  flex-shrink: 0;
  width: 93rpx;
  height: 78rpx;
  transform: scale(1.35);
}
.profile-service-copy {
  flex: 1;
  min-width: 0;
}
.profile-service-name {
  display: block;
  font-size: max(14px, 26rpx);
  font-weight: 700;
  line-height: 1.3;
}
.profile-service-description {
  display: block;
  margin-top: 4rpx;
  color: var(--profile-muted);
  font-size: max(11px, 19rpx);
  line-height: 1.4;
}
.profile-service-arrow {
  flex-shrink: 0;
  width: 25rpx;
  height: 25rpx;
  color: #5e6d89;
}
.profile-features {
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 7rpx 0;
  padding: 10rpx 10rpx 14rpx;
}
.profile-feature {
  min-height: 115rpx;
  color: #101a2d;
  font-size: max(11px, 19rpx);
}
.profile-feature-icon {
  width: 77rpx;
  height: 70rpx;
  transform: scale(1.38);
}
.profile-page .app-tap:active {
  opacity: 0.72;
}
@media screen and (max-width: 350px) {
  .profile-account-copy {
    margin-right: 137rpx;
  }
  .profile-account-art {
    right: 3rpx;
    width: 143rpx;
  }
  .profile-feature {
    font-size: 10px;
  }
}
</style>
