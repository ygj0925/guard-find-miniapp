<script setup lang="ts">
import { onLoad, onPageScroll, onReachBottom, onShow } from '@dcloudio/uni-app'
import { ref } from 'vue'
import { useCompactPageHeader } from '@/hooks/usePageHeaderLayout'
import PropertyBookingView from './components/PropertyBookingView.vue'

definePage({ style: { navigationStyle: 'custom', navigationBarTitleText: '看房预约', backgroundColor: '#F5F7FF' } })

const view = ref<InstanceType<typeof PropertyBookingView>>()
const propertyId = ref('')
const role = ref('')
const activation = ref(0)
const { compact, updateCompact } = useCompactPageHeader(16)
onPageScroll(updateCompact)
onLoad((query) => {
  propertyId.value = String(query?.propertyId || '')
  role.value = String(query?.role || '')
})
onShow(() => activation.value++)
onReachBottom(() => view.value?.loadMore())
</script>

<template>
  <PropertyBookingView ref="view" :property-id="propertyId" :initial-role="role" :activation="activation" :compact="compact" />
</template>
