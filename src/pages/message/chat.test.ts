import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { nextTick, reactive, ref, toRefs, watch } from 'vue'
import Chat from './chat.vue'

const { get, platform } = vi.hoisted(() => ({ get: vi.fn(), platform: { isH5: false } }))
vi.mock('@uni-helper/uni-env', () => platform)
vi.mock('@/http/http', () => ({ http: { get } }))
vi.mock('@/store/token', () => ({ useTokenStore: () => ({ validToken: 'test', updateNowTime: vi.fn() }) }))
vi.mock('@/utils/imSocket', () => ({
  disconnectImSocket: vi.fn(),
  isImSocketConnected: () => false,
  subscribeImSocket: () => () => {},
}))
vi.mock('@/utils/toLoginPage', () => ({ toLoginPage: vi.fn() }))

afterEach(() => vi.unstubAllGlobals())

it.each([
  [false, '王管家', '王管家'],
  [false, encodeURIComponent('李 & 王 100%'), '李 & 王 100%'],
  [false, '王管家 100%', '王管家 100%'],
  [true, '李 & 王 100%', '李 & 王 100%'],
  [true, '王管家 %26', '王管家 %26'],
] as const)('解析聊天标题并保留消息滚动、锚点和输入栏（H5=%s，昵称=%s）', async (isH5, peerName, title) => {
  platform.isH5 = isH5
  let show!: () => void
  let unload!: () => void
  for (const [name, value] of Object.entries({ ref, reactive, toRefs, watch, nextTick }))
    vi.stubGlobal(name, value)
  vi.stubGlobal('definePage', vi.fn())
  vi.stubGlobal('onLoad', (callback: (query: Record<string, string>) => void) => callback({ convId: '1', peerName }))
  vi.stubGlobal('onShow', (callback: () => void) => {
    show = callback
  })
  vi.stubGlobal('onHide', vi.fn())
  vi.stubGlobal('onUnload', (callback: () => void) => {
    unload = callback
  })
  get.mockResolvedValueOnce({ userId: '2' })
    .mockResolvedValueOnce([{ id: '3', senderId: '1', content: '你好' }])

  const wrapper = mount(Chat, {
    global: {
      stubs: {
        WeChatPageHeader: { props: ['scrolled', 'title'], template: '<header :data-scrolled="scrolled">{{ title }}</header>' },
        ScrollView: { template: '<div><slot /></div>' },
      },
    },
  })
  try {
    const header = wrapper.get('header')
    const list = wrapper.get('.chat-scroll')
    const composer = wrapper.get('.chat-composer').element
    expect(header.attributes('data-scrolled')).toBe('false')
    expect(header.text()).toBe(title)
    show()
    await flushPromises()
    expect(list.text()).toContain('你好')
    expect(list.attributes('scroll-into-view')).toBe('chat-scroll-end')

    for (const offset of [48, 1, 0, -2]) {
      list.element.dispatchEvent(new CustomEvent('scroll', { detail: { scrollTop: offset } }))
      await nextTick()
      expect(header.attributes('data-scrolled')).toBe(String(offset > 0))
      expect(wrapper.get('header').element).toBe(header.element)
      expect(wrapper.get('.chat-composer').element).toBe(composer)
    }
  }
  finally {
    unload()
    wrapper.unmount()
  }
})
