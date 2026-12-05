<script setup lang="ts">
import { onLoad, onShow } from '@dcloudio/uni-app'
import { ref } from 'vue'
import WeChatPageHeader from '@/components/WeChatPageHeader.vue'
import PropertyBookingView from './components/PropertyBookingView.vue'

definePage({ style: { navigationStyle: 'custom', navigationBarTitleText: '预约看房', backgroundColor: '#F5F7FF' } })

const propertyId = ref('')
const activation = ref(0)
onLoad((query) => {
  const id = String(query?.propertyId ?? '')
  propertyId.value = /^[1-9]\d*$/.test(id) ? id : ''
})
onShow(() => activation.value++)
</script>

<template>
  <PropertyBookingView v-if="propertyId" :property-id="propertyId" :activation="activation" />
  <view v-else class="app-page">
    <WeChatPageHeader title="预约看房" art="calendar" />
    <view class="app-content py-6">
      <view class="app-panel p-5">
        房源链接无效，请从房源详情重新进入。
      </view>
    </view>
  </view>
</template>
