import type { TabBar } from '@uni-helper/vite-plugin-uni-pages'
import type { CustomTabBarItem, NativeTabBarItem } from './types'

export const TABBAR_STRATEGY_MAP = {
  NO_TABBAR: 0,
  NATIVE_TABBAR: 1,
  CUSTOM_TABBAR: 2,
}

export const selectedTabbarStrategy = TABBAR_STRATEGY_MAP.CUSTOM_TABBAR

export const nativeTabbarList: NativeTabBarItem[] = [
  {
    iconPath: 'static/tabbar/home.png',
    selectedIconPath: 'static/tabbar/homeHL.png',
    pagePath: 'pages/index/index',
    text: '首页',
  },
  {
    iconPath: 'static/tabbar/personal.png',
    selectedIconPath: 'static/tabbar/personalHL.png',
    pagePath: 'pages/me/me',
    text: '我的',
  },
]

const TABBAR_ICON_BASE_URL = 'https://xbzw-web.oss-cn-shanghai.aliyuncs.com/assats/tabbar/3d/144'

export const customTabbarList: CustomTabBarItem[] = [
  {
    text: '首页',
    pagePath: 'pages/index/index',
    iconType: 'image',
    icon: `${TABBAR_ICON_BASE_URL}/home-inactive.png`,
    iconActive: `${TABBAR_ICON_BASE_URL}/home-active.png`,
  },
  {
    text: '预约',
    pagePath: 'pages/property/bookings',
    iconType: 'image',
    icon: `${TABBAR_ICON_BASE_URL}/booking-inactive.png`,
    iconActive: `${TABBAR_ICON_BASE_URL}/booking-active.png`,
  },
  {
    text: '消息',
    pagePath: 'pages/message/index',
    iconType: 'image',
    icon: `${TABBAR_ICON_BASE_URL}/message-inactive.png`,
    iconActive: `${TABBAR_ICON_BASE_URL}/message-active.png`,
  },
  {
    text: '我的',
    pagePath: 'pages/me/me',
    iconType: 'image',
    icon: `${TABBAR_ICON_BASE_URL}/mine-inactive.png`,
    iconActive: `${TABBAR_ICON_BASE_URL}/mine-active.png`,
  },
]

export const tabbarCacheEnable
  = [TABBAR_STRATEGY_MAP.NATIVE_TABBAR, TABBAR_STRATEGY_MAP.CUSTOM_TABBAR].includes(selectedTabbarStrategy)

export const customTabbarEnable = [TABBAR_STRATEGY_MAP.CUSTOM_TABBAR].includes(selectedTabbarStrategy)

export const needHideNativeTabbar = selectedTabbarStrategy === TABBAR_STRATEGY_MAP.CUSTOM_TABBAR

const _tabbarList = customTabbarEnable ? customTabbarList.map(item => ({ text: item.text, pagePath: item.pagePath })) : nativeTabbarList
export const tabbarList = customTabbarEnable ? customTabbarList : nativeTabbarList

export const isNativeTabbar = selectedTabbarStrategy === TABBAR_STRATEGY_MAP.NATIVE_TABBAR

const _tabbar: TabBar = {
  custom: selectedTabbarStrategy === TABBAR_STRATEGY_MAP.CUSTOM_TABBAR,
  color: '#657086',
  selectedColor: '#2D6FE6',
  backgroundColor: '#FFFFFF',
  borderStyle: 'white',
  height: '54px',
  fontSize: '10px',
  iconWidth: '24px',
  spacing: '3px',
  list: _tabbarList as unknown as TabBar['list'],
}

export const tabBar = tabbarCacheEnable ? _tabbar : undefined
