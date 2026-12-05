import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useCompactPageHeader(threshold = 48) {
  const compact = ref(false)
  function updateCompact({ scrollTop }: { scrollTop: number }) {
    // Leave the large title in place until it would otherwise scroll out of view.
    // A small gap between thresholds keeps the header stable around the boundary.
    if (scrollTop >= threshold)
      compact.value = true
    else if (scrollTop <= threshold / 2)
      compact.value = false
  }
  return { compact, updateCompact }
}

export function usePageHeaderLayout() {
  const headerStyle = ref<Record<string, string>>({})
  function updateHeaderLayout() {
    // #ifdef MP-WEIXIN
    if (typeof uni.getWindowInfo !== 'function')
      return
    const { statusBarHeight = 0, windowWidth } = uni.getWindowInfo()
    const style: Record<string, string> = { '--page-status-bar-height': `${statusBarHeight}px` }
    if (typeof uni.getMenuButtonBoundingClientRect === 'function') {
      const menu = uni.getMenuButtonBoundingClientRect()
      if (menu.height > 0 && menu.width > 0) {
        style['--page-nav-height'] = `${Math.max(44, menu.height + Math.max(0, menu.top - statusBarHeight) * 2)}px`
        style['--page-capsule-space'] = `${windowWidth - menu.left + 12}px`
      }
    }
    headerStyle.value = style
    // #endif
  }
  onMounted(() => {
    updateHeaderLayout()
    uni.onWindowResize?.(updateHeaderLayout)
  })
  onBeforeUnmount(() => uni.offWindowResize?.(updateHeaderLayout))
  return { headerStyle, updateHeaderLayout }
}
