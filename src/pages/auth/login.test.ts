import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LoginPage from './login.vue'

const api = vi.hoisted(() => ({
  login: vi.fn(),
  settings: vi.fn(),
  accept: vi.fn(),
  save: vi.fn(),
  hasLogin: false,
  load: vi.fn(),
  ready: vi.fn(),
}))

vi.mock('@dcloudio/uni-app', () => ({
  onLoad: (hook: typeof api.load) => { api.load = hook },
  onReady: (hook: typeof api.ready) => { api.ready = hook },
  onUnload: vi.fn(),
}))
vi.mock('@/api/login', () => ({ wechatMiniappLogin: api.login }))
vi.mock('@/api/operations', () => ({ fetchOpsSettings: api.settings, acceptPolicy: api.accept }))
vi.mock('@/store/token', () => ({
  useTokenStore: () => ({ setTokenInfo: api.save, updateNowTime: () => ({ hasLogin: api.hasLogin }) }),
}))

let page: ReturnType<typeof mount>
const session = { token: 'test-token', expiresIn: 3600 }

beforeEach(() => {
  vi.resetAllMocks()
  api.hasLogin = false
  vi.stubGlobal('definePage', vi.fn())
  vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/me/me' }, { route: 'pages/auth/login' }])
  vi.stubGlobal('uni', {
    login: vi.fn((options: { success: (value: { code: string }) => void }) => options.success({ code: 'session-code' })),
    showToast: vi.fn(),
    navigateBack: vi.fn(),
    redirectTo: vi.fn(),
    reLaunch: vi.fn(),
    switchTab: vi.fn(),
  })
  api.settings.mockResolvedValue({ policiesPublished: true, policyVersion: 'v1' })
  api.login.mockResolvedValue(session)
  page = mount(LoginPage)
})

afterEach(() => {
  page.unmount()
  vi.unstubAllGlobals()
})

function phoneButton() {
  return page.get('button.login-submit')
}

it('同意协议前不允许授权和提交手机号凭证', async () => {
  expect(page.get('.wechat-header-title').text()).toBe('手机号快捷登录')
  expect(page.get('.wechat-inline-art').attributes('src')).toMatch(/\/3d\/wanwan\.png$/)
  expect(page.find('[aria-label="返回"]').exists()).toBe(false)
  expect(phoneButton().attributes('open-type')).toBeUndefined()
  await phoneButton().trigger('tap')
  expect(page.text()).toContain('请先阅读并勾选')
  await phoneButton().trigger('getphonenumber', { detail: { code: 'phone-code' } })
  expect(api.login).not.toHaveBeenCalled()
})

it('取消授权时不登录，授权成功后记录协议并返回原页', async () => {
  await page.get('button.agreement-check').trigger('tap')
  expect(phoneButton().attributes('open-type')).toBe('getPhoneNumber')
  await phoneButton().trigger('getphonenumber', { detail: {} })
  expect(page.text()).toContain('手机号未授权')
  expect(api.login).not.toHaveBeenCalled()

  await phoneButton().trigger('getphonenumber', { detail: { code: 'phone-code' } })
  await flushPromises()
  expect(api.login).toHaveBeenCalledWith('session-code', 'phone-code')
  expect(api.accept).toHaveBeenCalledWith('v1', 'test-token')
  expect(api.save).toHaveBeenCalledWith(session)
  expect(uni.navigateBack).toHaveBeenCalledOnce()
})

it('协议写入失败时不保存登录态', async () => {
  api.accept.mockRejectedValue(new Error('协议写入失败'))
  await page.get('button.agreement-check').trigger('tap')
  await phoneButton().trigger('getphonenumber', { detail: { code: 'phone-code' } })
  await flushPromises()
  expect(page.text()).toContain('协议写入失败')
  expect(api.save).not.toHaveBeenCalled()
  expect(uni.navigateBack).not.toHaveBeenCalled()
})

async function authorize(redirect: string) {
  api.load({ redirect })
  api.ready()
  await page.get('button.agreement-check').trigger('tap')
  await phoneButton().trigger('getphonenumber', { detail: { code: 'phone-code' } })
  await flushPromises()
}

it('分享直达登录页，授权后替换登录页并完整保留聊天参数', async () => {
  const url = '/pages/message/chat?peerId=123&peerName=Lisa%20%26%20%E6%9D%8E%25&from=a%3Db%3Fc&empty='
  vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/auth/login' }])
  await authorize(encodeURIComponent(url))
  expect(uni.redirectTo).toHaveBeenCalledWith(expect.objectContaining({ url }))
  expect(uni.navigateBack).not.toHaveBeenCalled()
})

it('从 H5 分享直达时以原始 URL 恢复被框架多解码一次的嵌套参数', async () => {
  const url = '/pages/property/detail?id=42&ref=share%26a%3D1%3F&name=%E6%9D%8E%20%25&tag=a&tag=b&empty='
  vi.stubGlobal('getCurrentPages', () => [{
    route: 'pages/auth/login',
    $page: { fullPath: `/pages/auth/login?redirect=${encodeURIComponent(url)}` },
  }])
  await authorize(decodeURIComponent(url))
  expect(uni.redirectTo).toHaveBeenCalledWith(expect.objectContaining({ url }))
})

it('已登录分享直达无需重复授权，带参 tab 不通过 switchTab 丢参', () => {
  api.hasLogin = true
  vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/auth/login' }])
  const url = '/pages/property/bookings?status=WAIT&propertyId=101'
  api.load({ redirect: url })
  api.ready()
  expect(uni.reLaunch).toHaveBeenCalledWith(expect.objectContaining({ url }))
  expect(uni.switchTab).not.toHaveBeenCalled()
  expect(api.login).not.toHaveBeenCalled()
})

it('同一路由不同房源不能退回错误房源', async () => {
  vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/property/detail', options: { id: '11' } }, { route: 'pages/auth/login' }])
  const url = '/pages/property/detail?id=12'
  await authorize(url)
  expect(uni.redirectTo).toHaveBeenCalledWith(expect.objectContaining({ url }))
  expect(uni.navigateBack).not.toHaveBeenCalled()
})
