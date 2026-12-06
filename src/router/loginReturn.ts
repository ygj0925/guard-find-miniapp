import { isPageTabbar } from '@/tabbar/store'
import { ensureDecodeURIComponent, getAllPages, HOME_PAGE, pageUrl } from '@/utils'
import { LOGIN_PAGE_LIST } from './config'

// H5 已经解开外层 redirect，微信可能仍是编码串。内层查询串保持原样。
function safeDestination(redirect: unknown) {
  if (typeof redirect !== 'string' || !redirect)
    return ''
  const url = redirect.startsWith('/') ? redirect : ensureDecodeURIComponent(redirect)
  const path = url.split('?')[0]
  if (url.includes('#') || LOGIN_PAGE_LIST.includes(path) || !getAllPages().some(page => page.path === path))
    return ''
  return url
}

function openDestination(url: string, replace: boolean) {
  const path = url.split('?')[0]
  const fail = () => uni.switchTab({ url: HOME_PAGE })
  if (isPageTabbar(path)) {
    // switchTab 会丢弃查询参数。没有可返回的实例时，带参数的 tab 需要重新加载。
    if (url !== path)
      uni.reLaunch({ url, fail })
    else
      uni.switchTab({ url, fail })
  }
  else if (replace) {
    uni.redirectTo({ url, fail })
  }
  else {
    uni.navigateTo({ url, fail })
  }
}

export function returnAfterLogin(redirect?: unknown) {
  const pages = getCurrentPages()
  const previous = pages[pages.length - 2]
  const source = pageUrl(previous)
  const target = safeDestination(redirect)
  // 同一路径也可能是另一套房源。只有参数一致才复用原页面及其滚动、筛选和表单状态。
  if (previous && (!target || target === source) && !LOGIN_PAGE_LIST.includes(source.split('?')[0])) {
    uni.navigateBack({ fail: () => openDestination(target || safeDestination(source) || HOME_PAGE, true) })
    return
  }
  openDestination(target || HOME_PAGE, true)
}

export function bypassLogin(redirect: unknown) {
  const pages = getCurrentPages()
  const current = pageUrl(pages[pages.length - 1])
  const target = safeDestination(redirect) || HOME_PAGE
  if (current !== target)
    openDestination(target, false)
}
