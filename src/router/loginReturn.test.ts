import { afterEach, expect, it, vi } from 'vitest'
import { parseUrlToObj } from '@/utils'
import { EXCLUDE_LOGIN_PATH_LIST, LOGIN_PAGE } from './config'
import { navigateToInterceptor } from './interceptor'
import { returnAfterLogin } from './loginReturn'

const session = vi.hoisted(() => ({ hasLogin: false }))
vi.mock('@/store/token', () => ({ useTokenStore: () => ({ updateNowTime: () => session }) }))

afterEach(() => {
  session.hasLogin = false
  vi.unstubAllGlobals()
})

it.each([
  'https://example.com',
  '//example.com',
  '/pages/unknown',
  '/pages/../external',
  '/pages/auth/login?redirect=bad',
  '%2Fpages%2Fauth%2Flogin',
  '%252Fpages%252Fauth%252Flogin',
  '%E0%A4%A',
  '/pages/message/index#injected',
  '',
])('无有效来源时拒绝站外、未注册、嵌套登录或异常目标 %s', (redirect) => {
  vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/auth/login' }])
  returnAfterLogin(redirect)
  expect(uni.switchTab).toHaveBeenCalledWith(expect.objectContaining({ url: '/pages/index/index' }))
  expect(uni.navigateTo).not.toHaveBeenCalled()
  expect(uni.redirectTo).not.toHaveBeenCalled()
  expect(uni.reLaunch).not.toHaveBeenCalled()
})

it('已登录直接拦截登录页，普通导航保留目标参数，分享启动交由页面就绪后处理', () => {
  session.hasLogin = true
  const target = '/pages/property/detail?id=99&ref=a%26b%3Dc%3F'
  const url = `${LOGIN_PAGE}?redirect=${encodeURIComponent(target)}`
  expect(navigateToInterceptor.invoke({ url, isLaunch: true })).toBe(true)
  expect(uni.navigateTo).not.toHaveBeenCalled()
  expect(navigateToInterceptor.invoke({ url })).toBe(false)
  expect(uni.navigateTo).toHaveBeenCalledWith(expect.objectContaining({ url: target }))
  expect(navigateToInterceptor.invoke({ url: LOGIN_PAGE, query: { redirect: '/pages/message/index' } })).toBe(false)
  expect(uni.switchTab).toHaveBeenCalledWith(expect.objectContaining({ url: '/pages/message/index' }))
})

it('需登录的普通导航和分享启动均保留完整目标', () => {
  const path = '/pages/property/booking-detail'
  EXCLUDE_LOGIN_PATH_LIST.push(path)
  try {
    const url = `${path}?id=1&name=A%26B%3D%3F&tag=a&tag=b&empty=`
    expect(navigateToInterceptor.invoke({ url })).toBe(false)
    expect(navigateToInterceptor.invoke({ url: path, query: { id: '2', name: 'A&B=?', empty: '' }, isLaunch: true })).toBe(false)
    const targets = vi.mocked(uni.navigateTo).mock.calls.map(([options]) => parseUrlToObj(options.url).query.redirect)
    expect(targets).toEqual([url, `${path}?id=2&name=A%26B%3D%3F&empty=`])
  }
  finally {
    EXCLUDE_LOGIN_PATH_LIST.pop()
  }
})

it('解析 URL 参数只解一层且不截断嵌套问号、等号、空参数和不规范百分号', () => {
  expect(parseUrlToObj('/pages/message/chat?peerName=A%26B&value=a=b?c&flag&bad=100%&literal=%252F&%E9%94%AE=1').query)
    .toEqual({ peerName: 'A&B', value: 'a=b?c', flag: '', bad: '100%', literal: '%2F', 键: '1' })
})
