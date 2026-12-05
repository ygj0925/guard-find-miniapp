import type { CustomTabBarItem } from './types'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import TabbarItem from './TabbarItem.vue'

const storeState = vi.hoisted(() => ({ backToTopPath: '', curIdx: 0 }))

// mock tabbar store，避免 uni.getStorageSync 在模块加载时执行
vi.mock('./store', () => ({
  tabbarStore: {
    get curIdx() {
      return storeState.curIdx
    },
    isBackToTopPath: (path: string) => storeState.backToTopPath === path,
  },
}))

const baseItem: CustomTabBarItem = {
  text: '首页',
  pagePath: 'pages/index/index',
  iconType: 'unocss',
  icon: 'i-my-icons-home',
}

describe('tabbarItem', () => {
  let wrapper: ReturnType<typeof mount>

  beforeEach(() => {
    storeState.backToTopPath = ''
    storeState.curIdx = 0
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  it('渲染 text 文本', () => {
    wrapper = mount(TabbarItem, {
      props: { item: baseItem, index: 0 },
    })
    expect(wrapper.text()).toContain('首页')
  })

  it('isBulge=true 时不渲染文本', () => {
    wrapper = mount(TabbarItem, {
      props: { item: baseItem, index: 0, isBulge: true },
    })
    expect(wrapper.text()).not.toContain('首页')
  })

  it('iconType=unocss 时渲染图标 class', () => {
    wrapper = mount(TabbarItem, {
      props: { item: baseItem, index: 0 },
    })
    expect(wrapper.html()).toContain('i-my-icons-home')
  })

  it('选中时渲染实心图标', () => {
    const item: CustomTabBarItem = {
      ...baseItem,
      iconActive: 'i-my-icons-home-filled',
    }

    wrapper = mount(TabbarItem, {
      props: { item, index: 0 },
    })

    expect(wrapper.find('.i-my-icons-home-filled').exists()).toBe(true)
  })

  it('未选中时保留轮廓图标', () => {
    const item: CustomTabBarItem = {
      ...baseItem,
      iconActive: 'i-my-icons-home-filled',
    }
    storeState.curIdx = 1

    wrapper = mount(TabbarItem, {
      props: { item, index: 0 },
    })

    expect(wrapper.find('.i-my-icons-home').exists()).toBe(true)
    expect(wrapper.find('.i-my-icons-home-filled').exists()).toBe(false)
  })

  it.each([[0, 'active'], [1, 'inactive']])('图片图标显示对应状态（当前索引 %s）', (selectedIndex, state) => {
    storeState.curIdx = selectedIndex
    wrapper = mount(TabbarItem, {
      props: {
        item: { ...baseItem, iconType: 'image', icon: 'home-inactive.png', iconActive: 'home-active.png' },
        index: 0,
      },
    })

    expect(wrapper.get('image').attributes('src')).toBe(`home-${state}.png`)
  })

  it('回顶部状态覆盖图片和文本', () => {
    const item: CustomTabBarItem = {
      ...baseItem,
      iconType: 'image',
      icon: 'home-inactive.png',
    }
    storeState.backToTopPath = item.pagePath

    wrapper = mount(TabbarItem, {
      props: { item, index: 1 },
    })

    expect(wrapper.text()).toContain('回顶部')
    expect(wrapper.html()).toContain('i-carbon-up-to-top')
    expect(wrapper.find('image').exists()).toBe(false)
  })

  it('badge=dot 时渲染无文字的未读红点', () => {
    const item: CustomTabBarItem = { ...baseItem, badge: 'dot' }
    wrapper = mount(TabbarItem, {
      props: { item, index: 0 },
    })
    const dot = wrapper.get('.tabbar-badge-dot')
    expect(dot.text()).toBe('')
    expect(dot.attributes('aria-hidden')).toBe('true')
  })

  it('badge 为数字时渲染数字角标', () => {
    const item: CustomTabBarItem = { ...baseItem, badge: 5 }
    wrapper = mount(TabbarItem, {
      props: { item, index: 0 },
    })
    expect(wrapper.text()).toContain('5')
  })

  it('badge > 99 时显示 99+', () => {
    const item: CustomTabBarItem = { ...baseItem, badge: 100 }
    wrapper = mount(TabbarItem, {
      props: { item, index: 0 },
    })
    expect(wrapper.text()).toContain('99+')
  })
})
