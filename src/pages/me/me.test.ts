import { flushPromises, mount } from '@vue/test-utils'
import { nextTick, reactive } from 'vue'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import Page from './me.vue'

const mocks = vi.hoisted(() => ({ show: vi.fn(), getUserInfo: vi.fn(), login: vi.fn(), scroll: vi.fn() }))
let token: { validToken: string, hasLogin: boolean, updateNowTime: () => typeof token }
let wrapper: ReturnType<typeof mount> | undefined

vi.mock('@dcloudio/uni-app', () => ({ onShow: mocks.show, onHide: vi.fn(), onUnload: vi.fn(), onPageScroll: mocks.scroll }))
vi.mock('@/api/login', () => ({ getUserInfo: mocks.getUserInfo, logout: vi.fn() }))
vi.mock('@/store/token', () => ({ useTokenStore: () => token }))
vi.mock('@/store/user', () => ({ useUserStore: () => ({ setUserInfo: vi.fn(), clearUserInfo: vi.fn() }) }))
vi.mock('@/utils/messageBadge', () => ({ refreshMessageBadge: vi.fn(), setMessageBadge: vi.fn() }))
vi.mock('@/utils/toLoginPage', () => ({ toLoginPage: mocks.login }))

beforeEach(() => {
  vi.stubGlobal('definePage', vi.fn())
  vi.stubGlobal('uni', { navigateTo: vi.fn(), switchTab: vi.fn(), showToast: vi.fn() })
  mocks.show.mockClear()
  mocks.scroll.mockClear()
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

it('首屏显示展开标题，短距离滚动后固定标题栏', async () => {
  const page = render()
  const scroll = mocks.scroll.mock.calls[0][0]
  expect(page.find('.wechat-header').exists()).toBe(false)
  expect(page.get('.wechat-hero-title').text()).toBe('我的')
  expect(page.get('.wechat-header-subtitle').text()).toBe('管理收藏、租约与签约资料')

  scroll({ scrollTop: 20 })
  await nextTick()
  expect(page.get('.wechat-header').text()).toBe('我的')
  expect(decodeURIComponent(page.get('.wechat-inline-art').attributes('src'))).toContain('/01_用户头像.png')
  expect(page.find('.wechat-header-spacer').exists()).toBe(false)

  scroll({ scrollTop: 0 })
  await nextTick()
  expect(page.find('.wechat-header').exists()).toBe(false)
  expect(page.get('.wechat-hero-title').text()).toBe('我的')
})

it('访客可打开预约和消息页，访问私有入口时先登录', async () => {
  const page = render()
  expect(page.text()).toContain('未登录')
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
