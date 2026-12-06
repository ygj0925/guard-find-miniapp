import type { PageMetaDatum, SubPackages } from '@uni-helper/vite-plugin-uni-pages'
import { isMpWeixin } from '@uni-helper/uni-env'
import { pages, subPackages } from '@/pages.json'
import { isPageTabbar } from '@/tabbar/store'

export type PageInstance = Page.PageInstance<AnyObject, object> & { $page: Page.PageInstance<AnyObject, object> & { fullPath: string } }

export function getLastPage() {
  // getCurrentPages() 至少有1个元素，所以不再额外判断
  // const lastPage = getCurrentPages().at(-1)
  // 上面那个在低版本安卓中打包会报错，所以改用下面这个【虽然我加了 src/interceptions/prototype.ts，但依然报错】
  const pages = getCurrentPages()
  return pages[pages.length - 1] as PageInstance
}

interface RoutePage {
  route?: string
  options?: Record<string, unknown>
  $page?: { fullPath?: string, options?: Record<string, unknown> }
}

export function withRouteQuery(path: string, query: Record<string, unknown>) {
  // 微信 onLoad 的参数可能已经转义，uni-app 生成 $page.fullPath 时会再编码一次。
  const encode = (value: unknown) => encodeURIComponent(String(value ?? '')).replace(/%25([\da-f]{2})/gi, '%$1')
  const params = Object.entries(query).map(([key, value]) => `${encode(key)}=${encode(value)}`).join('&')
  return params ? `${path}?${params}` : path
}

export function pageUrl(page?: RoutePage) {
  const fullPath = page?.$page?.fullPath || ''
  const route = page?.route || fullPath.split('?')[0]
  if (!route)
    return ''
  const path = route.startsWith('/') ? route : `/${route}`
  const options = page?.options || page?.$page?.options || {}
  if (fullPath.includes('?') && !(isMpWeixin && Object.keys(options).length))
    return path + fullPath.slice(fullPath.indexOf('?'))
  return withRouteQuery(path, options)
}

export function currRoute() {
  return parseUrlToObj(pageUrl(getLastPage()))
}

export function ensureDecodeURIComponent(url: string) {
  try {
    return decodeURIComponent(url)
  }
  catch {
    return url
  }
}
/**
 * 解析 url 得到 path 和 query
 * 比如输入url: /pages/login/login?redirect=%2Fpages%2Fdemo%2Fbase%2Froute-interceptor
 * 输出: {path: /pages/login/login, query: {redirect: /pages/demo/base/route-interceptor}}
 */
export function parseUrlToObj(url: string) {
  const separator = url.indexOf('?')
  const path = separator < 0 ? url : url.slice(0, separator)
  const query: Record<string, string> = Object.create(null)
  if (separator >= 0) {
    for (const item of url.slice(separator + 1).split('&')) {
      if (!item)
        continue
      const index = item.indexOf('=')
      const key = index < 0 ? item : item.slice(0, index)
      const value = index < 0 ? '' : item.slice(index + 1)
      query[ensureDecodeURIComponent(key)] = ensureDecodeURIComponent(value)
    }
  }
  return { path, query }
}
/**
 * 得到所有的需要登录的 pages，包括主包和分包的
 * 这里设计得通用一点，可以传递 key 作为判断依据，默认是 excludeLoginPath, 与 route-block 配对使用
 * 如果没有传 key，则表示所有的 pages，如果传递了 key, 则表示通过 key 过滤
 */
export function getAllPages(key?: string) {
  // 这里处理主包
  const mainPages = (pages as PageMetaDatum[])
    .filter(page => !key || page[key])
    .map(page => ({
      ...page,
      path: `/${page.path}`,
    }))

  // 这里处理分包
  const subPages: PageMetaDatum[] = []
  ;(subPackages as SubPackages).forEach((subPageObj) => {
    // console.log(subPageObj)
    const { root } = subPageObj

    subPageObj.pages
      .filter(page => !key || page[key])
      .forEach((page) => {
        subPages.push({
          ...page,
          path: `/${root}/${page.path}`,
        })
      })
  })
  const result = [...mainPages, ...subPages]
  // console.log(`getAllPages by ${key} result: `, result)
  return result
}

export function isCurrentPageTabbar() {
  const { path } = currRoute()
  return isPageTabbar(path)
}

/**
 * 根据微信小程序当前环境，判断应该获取的 baseUrl
 */
export function getEnvBaseUrl() {
  // 请求基准地址
  let baseUrl = import.meta.env.VITE_SERVER_BASEURL

  // 微信小程序端按上传渠道区分地址，未配置的渠道回退到 VITE_SERVER_BASEURL
  if (isMpWeixin) {
    const {
      miniProgram: { envVersion },
    } = uni.getAccountInfoSync()

    switch (envVersion) {
      case 'develop':
        baseUrl = import.meta.env.VITE_SERVER_BASEURL__WEIXIN_DEVELOP || baseUrl
        break
      case 'trial':
        baseUrl = import.meta.env.VITE_SERVER_BASEURL__WEIXIN_TRIAL || baseUrl
        break
      case 'release':
        baseUrl = import.meta.env.VITE_SERVER_BASEURL__WEIXIN_RELEASE || baseUrl
        break
    }
  }

  return baseUrl
}

/**
 * 站内消息 WebSocket 服务根地址：显式配置 VITE_SERVER_WS_URL 时优先使用（可按渠道单独部署），
 * 否则从当前生效的 baseUrl 推导（只把 http/https 换成 ws/wss，其余原样保留），
 * 保证跟随 getEnvBaseUrl() 的渠道判断结果，不会体验版/正式版连到开发环境。
 * 后端 IM 端点为 /miniapp/ws/im?token=...（握手校验 Sa-Token），由 utils/imSocket.ts 拼接；
 * baseUrl 若带统一前缀（如 /api）必须保留，因此这里只做协议替换，不能只取协议+host。
 */
export function getEnvWsUrl() {
  const configured = import.meta.env.VITE_SERVER_WS_URL
  if (configured)
    return configured

  const baseUrl = getEnvBaseUrl()
  if (!/^https?:\/\//i.test(baseUrl))
    return ''

  return baseUrl.replace(/^http(s?):\/\//i, (_, s) => `ws${s ? 's' : ''}://`).replace(/\/+$/, '')
}

/**
 * 首页路径，通过 page.json 里面的 type 为 home 的页面获取，如果没有，则默认是第一个页面
 * 通常为 /pages/index/index
 */
export const HOME_PAGE = `/${(pages as PageMetaDatum[]).find(page => page.type === 'home')?.path || (pages as PageMetaDatum[])[0].path}`
