<script setup lang="ts">
import type { ImMessage } from '@/api/im'
import type { ChatState } from '@/utils/chatSync'
import { isH5 } from '@uni-helper/uni-env'
import {
  fetchMessages,
  fetchSupportMessages,
  getOrCreateConversation,
  sendMessage,
  sendSupportMessage,
} from '@/api/im'
import { getUserInfo } from '@/api/login'
import { fetchSupportContext } from '@/api/operations'
import { fetchLease } from '@/api/leases'
import WeChatPageHeader from '@/components/WeChatPageHeader.vue'
import { useTokenStore } from '@/store/token'
import { ensureDecodeURIComponent } from '@/utils'
import { createChatSync } from '@/utils/chatSync'
import { disconnectImSocket, isImSocketConnected, subscribeImSocket } from '@/utils/imSocket'
import { toLoginPage } from '@/utils/toLoginPage'

definePage({
  style: {
    navigationStyle: 'custom',
    navigationBarTitleText: '聊天',
    backgroundColor: '#F7F8FA',
  },
})

const chatTitle = ref('聊天')
const headerScrolled = ref(false)
const scrollAnchor = ref('')
const state = reactive<ChatState>({
  convId: '',
  myUserId: '',
  messages: [],
  lastId: '',
  draft: '',
  sending: false,
})
const { messages, draft, sending } = toRefs(state)
const contextProperty = ref<{ id: string, title: string } | null>(null)
const contextLease = ref<{ id: string, title: string } | null>(null)
let leaseId = ''
let contextGeneration = 0
const route = { convId: '', peerId: '', support: false }
const tokenStore = useTokenStore()
const sync = createChatSync(state, route, {
  token: () => tokenStore.validToken,
  user: getUserInfo,
  conversation: getOrCreateConversation,
  read: (id, afterId) => route.support ? fetchSupportMessages(afterId) : fetchMessages(id, afterId),
  send: (id, content) => route.support ? sendSupportMessage(content) : sendMessage(id, content),
  subscribe: (refresh, token) => subscribeImSocket((event) => {
    if (route.support
      ? event.action === 'admin_message'
      : event.action === 'new_message' && String(event.conversationId) === String(state.convId)) {
      refresh()
    }
  }, token, refresh),
  connected: isImSocketConnected,
  login: toLoginPage,
  error: title => uni.showToast({ title, icon: 'none' }),
  scroll: async (valid) => {
    await nextTick()
    if (!valid())
      return
    scrollAnchor.value = ''
    await nextTick()
    if (valid())
      scrollAnchor.value = 'chat-scroll-end'
  },
})

onLoad((query) => {
  leaseId = /^[1-9]\d*$/.test(String(query?.leaseId || '')) ? String(query?.leaseId) : ''
  route.support = query?.mode === 'support'
  route.convId = String(query?.convId || '')
  route.peerId = String(query?.peerId || '')
  // H5 的 onLoad 已得到解码后的昵称，再解码会破坏字面量 %26 或抛出 URIError。
  const peerName = query?.peerName || '对方'
  chatTitle.value = route.support ? '公寓管家' : isH5 ? peerName : ensureDecodeURIComponent(peerName)
})
watch(() => tokenStore.validToken, (token) => {
  contextGeneration++
  contextLease.value = null
  contextProperty.value = null
  if (!token)
    disconnectImSocket()
  sync.tokenChanged(token)
}, { flush: 'sync' })
watch(draft, () => sync.draftChanged(), { flush: 'sync' })
onShow(() => {
  // Refresh expiry while still hidden, then initialize exactly once for this show.
  tokenStore.updateNowTime()
  sync.show()
  const current = ++contextGeneration
  const token = tokenStore.validToken
  if (route.support && token && leaseId) {
    void fetchLease(leaseId).then((result) => {
      if (current !== contextGeneration || token !== tokenStore.validToken)
        return
      contextLease.value = { id: result.id, title: result.title }
      contextProperty.value = { id: result.propertyId, title: result.propertyTitle }
      if (!state.draft)
        state.draft = `咨询合同 ${result.id}（${result.propertyTitle}）：`
    }).catch(() => {})
  }
  else if (route.support && token) {
    void fetchSupportContext().then((result) => {
      if (current === contextGeneration && token === tokenStore.validToken)
        contextProperty.value = result.property?.[0] || null
    }).catch(() => {})
  }
})
onHide(() => {
  contextGeneration++
  sync.hide()
})
onUnload(() => {
  contextGeneration++
  sync.unload()
})
const onSend = () => sync.send()

function openContext() {
  if (contextProperty.value)
    uni.navigateTo({ url: `/pages/property/detail?id=${contextProperty.value.id}` })
}
function openContract() {
  if (contextLease.value)
    uni.navigateTo({ url: `/pages/property/lease-detail?id=${contextLease.value.id}` })
}
function fromPeer(item: ImMessage) {
  return String(item.senderId) !== state.myUserId
}

function formatTime(value?: string) {
  return value ? value.replace('T', ' ').slice(5, 16) : ''
}
</script>

<template>
  <view class="chat-page app-page">
    <WeChatPageHeader art="chat" :title="chatTitle" :scrolled="headerScrolled" />
    <scroll-view
      class="chat-scroll"
      scroll-y
      :scroll-into-view="scrollAnchor"
      @scroll="headerScrolled = $event.detail.scrollTop > 0"
    >
      <view v-if="contextLease" class="app-panel mb-4 p-4">
        <text class="text-sm text-app-muted">正在咨询的合同</text><button class="app-tap mt-2 text-brand-blue" @tap="openContract">
          {{ contextLease.title }} · {{ contextLease.id }}
        </button>
      </view>
      <view v-if="contextProperty" class="app-panel mb-4 p-4">
        <text class="text-sm text-app-muted">最近咨询房源</text><button class="app-tap mt-2 text-brand-blue" @tap="openContext">
          {{ contextProperty.title }}
        </button>
      </view>
      <view v-if="messages.length" class="px-3 pt-3">
        <view
          v-for="item in messages"
          :key="item.id"
          class="mb-3 flex"
          :class="fromPeer(item) ? 'justify-start' : 'justify-end'"
        >
          <view
            class="max-w-70% rounded-2xl px-3 py-2"
            :class="
              fromPeer(item)
                ? 'border border-solid border-#EBEEF5 bg-white'
                : 'bg-#1677FF'
            "
          >
            <text
              class="block break-all text-sm leading-6"
              :class="fromPeer(item) ? 'text-#303133' : 'text-white'"
            >
              {{ item.content }}
            </text>
            <text
              v-if="formatTime(item.createTime)"
              class="mt-1 block text-right text-xs"
              :class="fromPeer(item) ? 'text-#C0C4CC' : 'text-white/70'"
            >
              {{ formatTime(item.createTime) }}
            </text>
          </view>
        </view>
      </view>
      <view v-else class="py-20 text-center text-sm text-#909399">
        还没有消息,说点什么吧
      </view>
      <view id="chat-scroll-end" class="chat-scroll-end" />
    </scroll-view>

    <!-- 输入条 -->
    <view
      class="chat-composer flex shrink-0 items-center gap-2 border-t border-app-border border-solid bg-white px-3 pt-2"
    >
      <input
        v-model="draft"
        :maxlength="2000"
        class="min-h-11 min-w-0 flex-1 border border-app-border rounded-full border-solid bg-app-soft px-4 text-sm"
        placeholder="输入消息…"
        confirm-type="send"
        :adjust-position="true"
        @confirm="onSend"
      >
      <button
        class="app-primary-button m-0 shrink-0 rounded-full"
        :disabled="!draft.trim() || sending"
        @tap="onSend"
      >
        发送
      </button>
    </view>
  </view>
</template>

<style scoped>
.chat-page {
  display: flex;
  flex-direction: column;
  height: var(--app-viewport-height, 100vh);
  min-height: 0;
  overflow: hidden;
}
.chat-scroll {
  flex: 1;
  height: 0;
  min-height: 0;
}
.chat-scroll-end {
  height: 1px;
}
.chat-composer {
  padding-bottom: calc(8px + env(safe-area-inset-bottom));
}
</style>
