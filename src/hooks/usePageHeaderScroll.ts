import type { InjectionKey, Ref } from 'vue'
import { ref } from 'vue'

interface PageInstance {
  $mpType?: string
}

export const pageHeaderScrolledKey: symbol & InjectionKey<Ref<boolean>> = Symbol('pageHeaderScrolled')
const scrollStates = new WeakMap<PageInstance, Ref<boolean>>()
// #ifdef H5
const hiddenPages = new WeakSet<PageInstance>()
// #endif

// Each page on the navigation stack keeps its own scroll state, including cached tabs.
export const pageHeaderScrollMixin = {
  provide(this: PageInstance) {
    if (this.$mpType !== 'page')
      return {}
    const scrolled = ref(false)
    scrollStates.set(this, scrolled)
    return { [pageHeaderScrolledKey]: scrolled }
  },
  onPageScroll(this: PageInstance, { scrollTop }: { scrollTop: number }) {
    // #ifdef H5
    if (hiddenPages.has(this))
      return
    // #endif
    const scrolled = scrollStates.get(this)
    if (scrolled)
      scrolled.value = scrollTop > 0
  },
  // #ifdef H5
  onShow(this: PageInstance) {
    if (this.$mpType !== 'page')
      return
    hiddenPages.delete(this)
    // Vue Router restores the document offset after activating the cached page.
    requestAnimationFrame(() => {
      const scrolled = scrollStates.get(this)
      if (scrolled && !hiddenPages.has(this))
        scrolled.value = window.scrollY > 0
    })
  },
  onHide(this: PageInstance) {
    if (this.$mpType === 'page')
      hiddenPages.add(this)
  },
  // #endif
}
