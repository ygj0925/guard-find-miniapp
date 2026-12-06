import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { returnAfterLogin } from '@/router/loginReturn'
import { parseUrlToObj } from './index'
import { navigateToLoginPage, toLoginPage } from './toLoginPage'

vi.mock('@uni-helper/uni-env', () => ({ isMpWeixin: true }))

describe('toLoginPage', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('getCurrentPages', vi.fn().mockReturnValue([{
      route: 'pages/position/detail',
      $page: { fullPath: '/pages/position/detail?id=42&from=search' },
    }]))
  })

  afterEach(() => {
    toLoginPage.cancel()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('automatically carries the complete current route as the login redirect', () => {
    toLoginPage()
    vi.advanceTimersByTime(500)

    expect(uni.navigateTo).toHaveBeenCalledWith({
      url: '/pages/auth/login?redirect=%2Fpages%2Fposition%2Fdetail%3Fid%3D42%26from%3Dsearch',
    })
  })

  it('keeps an explicitly supplied redirect unchanged', () => {
    toLoginPage({ queryString: '?redirect=%2Fpages%2Fnotification%2Findex' })
    vi.advanceTimersByTime(500)

    expect(uni.navigateTo).toHaveBeenCalledWith({
      url: '/pages/auth/login?redirect=%2Fpages%2Fnotification%2Findex',
    })
  })

  it.each(['/pages/property/detail', '/pages/index/index'])('登录后复用原有页面实例 %s，回退失败时仍带回完整查询参数', (path) => {
    const url = `${path}?id=42&name=Lee%26%E6%9D%8E%25&from=a=b?c&empty=&tag=a&tag=b`
    const pages = [{ route: path, $page: { fullPath: url } }]
    vi.stubGlobal('getCurrentPages', () => pages)
    toLoginPage()
    const login = vi.mocked(uni.navigateTo).mock.calls[0][0].url
    const { redirect } = parseUrlToObj(login).query
    expect(redirect).toBe(url)
    pages.push({ route: 'pages/auth/login', $page: { fullPath: login } })
    returnAfterLogin(redirect)
    expect(uni.navigateBack).toHaveBeenCalledOnce()
    expect(uni.redirectTo).not.toHaveBeenCalled()
    expect(uni.switchTab).not.toHaveBeenCalled()
    expect(uni.reLaunch).not.toHaveBeenCalled()
    vi.mocked(uni.navigateBack).mock.calls[0][0]?.fail?.({ errMsg: 'fail' })
    const navigation = path === '/pages/index/index' ? uni.reLaunch : uni.redirectTo
    expect(navigation).toHaveBeenCalledWith(expect.objectContaining({ url }))
  })

  it('微信原生 options 优先于框架二次编码的 fullPath，中文、保留字符与空值仅编码一次', () => {
    vi.stubGlobal('getCurrentPages', () => [{
      route: 'pages/message/chat',
      options: { peerId: '31', peerName: 'Lee%20%26%20%E6%9D%8E', note: '南&北=?#100%', empty: '' },
      $page: { fullPath: '/pages/message/chat?peerId=31&peerName=Lee%2520%2526%2520%25E6%259D%258E&note=unused' },
    }])
    toLoginPage({ mode: 'reLaunch', queryString: 'from=auth' })
    const login = vi.mocked(uni.reLaunch).mock.calls[0][0].url
    expect(parseUrlToObj(login).query).toEqual({
      from: 'auth',
      redirect: '/pages/message/chat?peerId=31&peerName=Lee%20%26%20%E6%9D%8E&note=%E5%8D%97%26%E5%8C%97%3D%3F%23100%25&empty=',
    })
  })

  it('只有原生路由与 options 也能跳转，已在登录页不重复打开', async () => {
    vi.stubGlobal('getCurrentPages', () => [{ route: 'pages/property/booking-detail', options: { id: '8', source: 'share' } }])
    toLoginPage()
    expect(uni.navigateTo).toHaveBeenCalledWith({ url: '/pages/auth/login?redirect=%2Fpages%2Fproperty%2Fbooking-detail%3Fid%3D8%26source%3Dshare' })
    vi.stubGlobal('getCurrentPages', () => [{ route: '/pages/auth/login' }])
    await expect(navigateToLoginPage()).resolves.toEqual({ status: 'already-open' })
    expect(uni.navigateTo).toHaveBeenCalledOnce()
  })
})
