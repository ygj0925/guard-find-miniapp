<script setup lang="ts">
import { onLoad, onReachBottom, onShow } from '@dcloudio/uni-app'
import { ref } from 'vue'
import PropertyBookingView from './components/PropertyBookingView.vue'

definePage({ style: { navigationStyle: 'custom', navigationBarTitleText: '看房预约', backgroundColor: '#F5F7FF' } })

const view = ref<InstanceType<typeof PropertyBookingView>>()
const propertyId = ref('')
const role = ref('')
const activation = ref(0)
onLoad((query) => {
  propertyId.value = String(query?.propertyId || '')
  role.value = String(query?.role || '')
})
onShow(() => activation.value++)
onReachBottom(() => view.value?.loadMore())
</script>

<template>
  <PropertyBookingView ref="view" :property-id="propertyId" :initial-role="role" :activation="activation" />
</template>
