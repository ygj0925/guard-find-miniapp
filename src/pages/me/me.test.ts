import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { pageHeaderScrollMixin } from '@/hooks/usePageHeaderScroll'
import Page from './me.vue'

const mocks = vi.hoisted(() => ({ show: vi.fn(), getUserInfo: vi.fn(), login: vi.fn() }))
let token: { validToken: string, hasLogin: boolean, updateNowTime: () => typeof token }
let wrapper: ReturnType<typeof mount> | undefined

vi.mock('@dcloudio/uni-app', () => ({ onShow: mocks.show, onHide: vi.fn(), onUnload: vi.fn() }))
vi.mock('@/api/login', () => ({ getUserInfo: mocks.getUserInfo, logout: vi.fn() }))
vi.mock('@/store/token', () => ({ useTokenStore: () => token }))
vi.mock('@/store/user', () => ({ useUserStore: () => ({ setUserInfo: vi.fn(), clearUserInfo: vi.fn() }) }))
vi.mock('@/utils/messageBadge', () => ({ refreshMessageBadge: vi.fn(), setMessageBadge: vi.fn() }))
vi.mock('@/utils/toLoginPage', () => ({ toLoginPage: mocks.login }))

beforeEach(() => {
  vi.stubGlobal('definePage', vi.fn())
  vi.stubGlobal('uni', { navigateTo: vi.fn(), switchTab: vi.fn(), showToast: vi.fn() })
  mocks.show.mockClear()
  mocks.login.mockClear()
  mocks.getUserInfo.mockReset()
  token = reactive({
    validToken: '',
    get hasLogin() { return !!this.validToken },
    updateNowTime: () => token,
  })
})

afterEach(() => {
  wrapper?.unmount()
  wrapper = undefined
  vi.unstubAllGlobals()
})

function render() {
  wrapper = mount(Page)
  mocks.show.mock.calls[0][0]()
  return wrapper
}

it('首屏、滚动和回顶沿用同一标题栏与头像，标题下无副标题', async () => {
  const page = { $mpType: 'page' }
  wrapper = mount(Page, { global: { provide: pageHeaderScrollMixin.provide.call(page) } })
  const header = wrapper.get('.wechat-header')
  expect(header.get('.wechat-header-title').text()).toBe('我的')
  expect(wrapper.get('.wechat-header-shell').text()).toBe('我的')
  expect(decodeURIComponent(header.get('.wechat-inline-art').attributes('src'))).toContain('/01_用户头像.png')
  const content = header.text()
  for (const scrollTop of [20, 0]) {
    pageHeaderScrollMixin.onPageScroll.call(page, { scrollTop })
    await nextTick()
    expect(header.classes()).toContain(scrollTop ? 'is-translucent' : 'is-transparent')
    expect(wrapper.get('.wechat-header').element).toBe(header.element)
    expect(header.text()).toBe(content)
  }
})

it('访客可打开预约和消息页，访问私有入口时先登录', async () => {
  const page = render()
  expect(page.text()).toContain('未登录')
  await page.get('button[aria-label="联系公寓管家"]').trigger('tap')
  expect(uni.navigateTo).toHaveBeenCalledWith({ url: '/pages/message/support' })
  expect(mocks.login).not.toHaveBeenCalled()
  vi.mocked(uni.navigateTo).mockClear()
  await page.get('button[aria-label="登录账号"]').trigger('tap')
  await page.get('button[aria-label="我的收藏"]').trigger('tap')
  await page.get('button[aria-label="我的房源"]').trigger('tap')
  await page.get('button[aria-label="我的账单"]').trigger('tap')
  expect(mocks.login).toHaveBeenCalledTimes(4)
  expect(mocks.getUserInfo).not.toHaveBeenCalled()
  expect(uni.navigateTo).not.toHaveBeenCalled()
  await page.get('button[aria-label="看房预约"]').trigger('tap')
  await page.get('button[aria-label="消息通知"]').trigger('tap')
  expect(uni.switchTab).toHaveBeenNthCalledWith(1, { url: '/pages/property/bookings' })
  expect(uni.switchTab).toHaveBeenNthCalledWith(2, { url: '/pages/message/index' })
})

it('房源入口区分普通账号和管家，切换账号时清除旧资料', async () => {
  token.validToken = 'regular'
  mocks.getUserInfo.mockResolvedValueOnce({ nickname: '普通用户', isPropertyManager: false })
  const page = render()
  await flushPromises()
  expect(page.text()).toContain('普通用户')
  await page.get('button[aria-label="我的房源"]').trigger('tap')
  expect(uni.showToast).toHaveBeenCalledWith({ title: '该功能仅向公寓管家开放', icon: 'none' })
  expect(uni.navigateTo).not.toHaveBeenCalled()

  token.validToken = 'manager'
  await nextTick()
  expect(page.text()).not.toContain('普通用户')
  mocks.getUserInfo.mockResolvedValueOnce({ nickname: '管家用户', isPropertyManager: true })
  mocks.show.mock.calls[0][0]()
  await flushPromises()
  await page.get('button[aria-label="我的房源"]').trigger('tap')
  expect(uni.navigateTo).toHaveBeenCalledWith({ url: '/pages/property/personal?kind=mine' })
  await page.get('button[aria-label="编辑昵称和头像"]').trigger('tap')
  expect(uni.navigateTo).toHaveBeenLastCalledWith({ url: '/pages/me/profile' })
})
