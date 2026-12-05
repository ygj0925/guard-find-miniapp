import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import LoginPage from './login.vue'

const api = vi.hoisted(() => ({
  login: vi.fn(),
  settings: vi.fn(),
  accept: vi.fn(),
  save: vi.fn(),
}))

vi.mock('@dcloudio/uni-app', () => ({ onUnload: vi.fn() }))
vi.mock('@/api/login', () => ({ wechatMiniappLogin: api.login }))
vi.mock('@/api/operations', () => ({ fetchOpsSettings: api.settings, acceptPolicy: api.accept }))
vi.mock('@/store/token', () => ({ useTokenStore: () => ({ setTokenInfo: api.save }) }))

let page: ReturnType<typeof mount>
const session = { token: 'test-token', expiresIn: 3600 }

beforeEach(() => {
  vi.resetAllMocks()
  vi.stubGlobal('definePage', vi.fn())
  vi.stubGlobal('getCurrentPages', () => [{}, {}])
  vi.stubGlobal('uni', {
    login: vi.fn((options: { success: (value: { code: string }) => void }) => options.success({ code: 'session-code' })),
    showToast: vi.fn(),
    navigateBack: vi.fn(),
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
