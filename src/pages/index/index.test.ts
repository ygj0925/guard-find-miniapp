import type { Property } from '@/api/property'
import { flushPromises, mount } from '@vue/test-utils'
import { vi } from 'vitest'
import { pageHeaderScrollMixin } from '@/hooks/usePageHeaderScroll'
import IndexPage from './index.vue'

const state = vi.hoisted(() => ({
  fetch: vi.fn(),
  home: vi.fn(),
  favorite: vi.fn(),
  token: '',
  load: undefined as undefined | (() => void),
  more: undefined as undefined | (() => void),
  unload: undefined as undefined | (() => void),
  scroll: undefined as undefined | ((event: { scrollTop: number }) => void),
}))
vi.mock('@dcloudio/uni-app', () => ({
  onLoad: (fn: () => void) => { state.load = fn },
  onReachBottom: (fn: () => void) => { state.more = fn },
  onUnload: (fn: () => void) => { state.unload = fn },
  onPageScroll: (fn: (event: { scrollTop: number }) => void) => { state.scroll = fn },
  onPullDownRefresh: vi.fn(),
  onShow: vi.fn(),
  onShareAppMessage: vi.fn(),
  onShareTimeline: vi.fn(),
}))
vi.mock('@/api/property', async original => ({
  ...await original<typeof import('@/api/property')>(),
  fetchProperties: state.fetch,
  fetchRegionTree: vi.fn().mockResolvedValue([
    { code: 110000, name: '北京市', children: [{ code: 110101, name: '东城区', children: [] }] },
    { code: 310000, name: '上海市', children: [] },
    { code: 320000, name: '江苏省', children: [{ code: 320500, name: '苏州市', children: [] }] },
    { code: 330000, name: '浙江省', children: [
      { code: 330100, name: '杭州市', children: [] },
      { code: 330300, name: '温州市', children: [] },
    ] },
  ]),
  toggleFavorite: state.favorite,
}))
vi.mock('@/api/propertyHome', () => ({ fetchPropertyHome: state.home }))
vi.mock('@/store/token', () => ({ useTokenStore: () => ({ updateNowTime: () => ({ hasLogin: !!state.token, validToken: state.token }) }) }))
vi.mock('@/utils/toLoginPage', () => ({ toLoginPage: vi.fn() }))
vi.mock('@/utils/messageBadge', () => ({ refreshMessageBadge: vi.fn() }))

function property(id: string): Property {
  return { id, title: `房源${id}`, price: 2000, priceType: 'rent', propertyType: 'apartment', images: [] } as unknown as Property
}
function button(wrapper: ReturnType<typeof mount>, text: string) {
  return wrapper.findAll('button').find(item => item.text().replace('HOT', '').trim() === text)!
}
async function openCities(wrapper: ReturnType<typeof mount>) {
  await wrapper.get('[aria-label="选择城市"]').trigger('tap')
  await wrapper.get('[aria-label="切换城市"]').trigger('tap')
}

async function render() {
  const page = { $mpType: 'page' }
  const wrapper = mount(IndexPage, {
    global: {
      provide: pageHeaderScrollMixin.provide.call(page),
      stubs: {
        'page-meta': true,
        'scroll-view': { template: '<div><slot /></div>' },
        'swiper': { template: '<div><slot /></div>' },
        'swiper-item': { template: '<div><slot /></div>' },
      },
    },
  })
  const updateFilters = state.scroll
  state.scroll = (event) => {
    pageHeaderScrollMixin.onPageScroll.call(page, event)
    updateFilters?.(event)
  }
  state.load?.()
  await flushPromises()
  return wrapper
}

beforeEach(() => {
  vi.stubGlobal('definePage', vi.fn())
  vi.stubGlobal('uni', { pageScrollTo: vi.fn(), navigateTo: vi.fn(), showModal: vi.fn(), showToast: vi.fn(), makePhoneCall: vi.fn() })
  Object.assign(uni, { createSelectorQuery: () => {
    const query = {
      select: () => query,
      boundingClientRect: () => query,
      exec: (callback: (rects: unknown[]) => void) => callback([{ top: 400 }, { height: 48 }, { height: 112 }]),
    }
    return query
  } })
  state.fetch.mockReset().mockResolvedValue({ list: [property('1')], total: 3 })
  state.home.mockReset().mockResolvedValue({ supportPhone: null, serviceHours: null, banners: [], activities: [] })
  state.favorite.mockReset().mockResolvedValue({ favorited: true })
  state.token = ''
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('首页搜索与分页', () => {
  it('只选户型且查询有结果时，在筛选栏下显示可取消的标签，不显示房源数量提示', async () => {
    state.fetch.mockResolvedValue({ list: [property('1')], total: 5 })
    const wrapper = await render()
    await button(wrapper, '户型').trigger('tap')
    await button(wrapper, '1居').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await flushPromises()
    expect(wrapper.get('.filter-row + .applied-filters .filter-chip-label').text()).toBe('1居')
    expect(wrapper.find('.filter-reset').exists()).toBe(false)
    expect(wrapper.text()).toContain('房源1')
    expect(wrapper.text()).not.toContain('为你找到')
    await wrapper.get('.filter-chip .i-carbon-close').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, roomCount: undefined }))
    expect(wrapper.find('.applied-filters').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('为你找到')
    wrapper.unmount()
  })

  it('展示已提交的组合筛选，三项起显示重置，移除位置后回到第一页并沿用其余条件', async () => {
    const wrapper = await render()
    const labels = () => wrapper.findAll('.filter-chip-label').map(item => item.text())
    expect(wrapper.find('.applied-filters').exists()).toBe(false)
    await button(wrapper, '位置').trigger('tap')
    await button(wrapper, '浦东新区').trigger('tap')
    await button(wrapper, '洋泾').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await button(wrapper, '户型').trigger('tap')
    await button(wrapper, '1居').trigger('tap')
    expect(labels()).toEqual(['浦东新区-洋泾'])
    await wrapper.get('.confirm').trigger('tap')
    expect(labels()).toEqual(['浦东新区-洋泾', '1居'])
    expect(wrapper.find('.filter-reset').exists()).toBe(false)
    await button(wrapper, '租金').trigger('tap')
    await button(wrapper, '1000元以下').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await flushPromises()
    expect(labels()).toEqual(['浦东新区-洋泾', '1居', '0-1000元'])
    expect(wrapper.get('.filter-chip-scroll + .filter-reset').text()).toBe('重置')
    state.more?.()
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    await wrapper.get('[aria-label="取消筛选：浦东新区-洋泾"]').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 1, city: undefined, district: undefined, neighborhood: undefined, roomCount: 1, maxPrice: 1000,
    }))
    expect(wrapper.find('.filter-reset').exists()).toBe(false)
    await wrapper.get('[aria-label="取消筛选：0-1000元"]').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      maxPrice: undefined, minPrice: undefined, priceType: undefined, priceUnit: undefined, roomCount: 1,
    }))
    await wrapper.get('[aria-label="取消筛选：1居"]').trigger('tap')
    expect(wrapper.find('.applied-filters').exists()).toBe(false)
    wrapper.unmount()
  })

  it('空列表按项取消多选亮点，总重置同时清理搜索、地铁和其他条件', async () => {
    state.fetch.mockResolvedValue({ list: [], total: 0 })
    const wrapper = await render()
    const input = wrapper.get<HTMLInputElement>('input[aria-label="房源关键词"]')
    await input.setValue('公园')
    await input.trigger('confirm')
    await button(wrapper, '位置').trigger('tap')
    await button(wrapper, '地铁').trigger('tap')
    await button(wrapper, '1号线').trigger('tap')
    await button(wrapper, '莘庄').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await button(wrapper, '更多').trigger('tap')
    await button(wrapper, '低楼层').trigger('tap')
    await button(wrapper, '亮点').trigger('tap')
    await button(wrapper, '地暖').trigger('tap')
    await button(wrapper, '带阳台').trigger('tap')
    await button(wrapper, '入住时间').trigger('tap')
    await button(wrapper, '随时入住').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await flushPromises()
    expect(wrapper.findAll('.filter-chip-label').map(item => item.text())).toEqual([
      '公园', '1号线-莘庄', '低楼层', '地暖', '带阳台', '随时入住',
    ])
    expect(wrapper.text()).toContain('没有找到符合条件的房源')
    await input.setValue('未提交')
    await wrapper.get('[aria-label="取消筛选：地暖"]').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 1, highlights: '带阳台', keyword: '公园', metroStation: '莘庄', availableWithinDays: 0,
    }))
    expect(input.element.value).toBe('未提交')
    await button(wrapper, '更多').trigger('tap')
    await button(wrapper, '亮点').trigger('tap')
    expect(button(wrapper, '地暖').attributes('aria-pressed')).toBe('false')
    expect(button(wrapper, '带阳台').attributes('aria-pressed')).toBe('true')
    await wrapper.get('.filter-mask').trigger('tap')
    await wrapper.get('.filter-reset').trigger('tap')
    await flushPromises()
    expect(state.fetch.mock.calls.at(-1)?.[0]).toEqual(state.fetch.mock.calls[0][0])
    expect(input.element.value).toBe('')
    expect(wrapper.find('.applied-filters').exists()).toBe(false)
    expect(wrapper.text()).toContain('房源还在准备中')
    wrapper.unmount()
  })

  it('取消单项保留排序和日租金额，取消最后的租金条件才清除计价单位', async () => {
    const wrapper = await render()
    await button(wrapper, '排序').trigger('tap')
    await button(wrapper, '价格从低到高').trigger('tap')
    expect(wrapper.find('.applied-filters').exists()).toBe(false)
    await button(wrapper, '户型').trigger('tap')
    await button(wrapper, '民宿短租').trigger('tap')
    await button(wrapper, '30-50㎡').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await button(wrapper, '租金').trigger('tap')
    await button(wrapper, '100-200').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await wrapper.get('[aria-label="取消筛选：民宿短租"]').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      sort: 'priceAsc', priceType: 'rent', priceUnit: 'day', minPrice: 100, maxPrice: 200, rentalMode: undefined,
    }))
    await wrapper.get('[aria-label="取消筛选：30-50㎡"]').trigger('tap')
    await wrapper.get('[aria-label="取消筛选：100-200元/天"]').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      sort: 'priceAsc', minArea: undefined, maxArea: undefined, priceType: undefined, priceUnit: undefined,
    }))
    wrapper.unmount()
  })

  it('定位仅由用户发起，坐标无城市时可以手选，迟到的定位不覆盖手选结果', async () => {
    const getLocation = vi.fn()
    Object.assign(uni, { getLocation })
    const wrapper = await render()
    expect(getLocation).not.toHaveBeenCalled()
    const selectCity = wrapper.get('.filter-button[aria-label="选择城市"]')
    expect(selectCity.text()).toBe('位置')
    await openCities(wrapper)
    await button(wrapper, '使用定位城市').trigger('tap')
    const first = getLocation.mock.calls[0][0]
    first.success({ latitude: 39.9, longitude: 116.4 })
    first.complete()
    await flushPromises()
    expect(state.fetch).toHaveBeenCalledTimes(1)
    expect(uni.showToast).toHaveBeenCalledWith(expect.objectContaining({ title: '未能确定所在城市，请手动选择' }))
    await button(wrapper, '使用定位城市').trigger('tap')
    await button(wrapper, '北京').trigger('tap')
    getLocation.mock.calls[1][0].success({ address: { city: '上海市' } })
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: '北京市' }))
    expect(selectCity.text()).toContain('北京')
    await openCities(wrapper)
    await button(wrapper, '不限城市').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: undefined }))
    expect(selectCity.text()).toBe('位置')
    wrapper.unmount()
  })

  it('定位地址匹配行政区后按同一城市展示并请求房源', async () => {
    Object.assign(uni, { getLocation: vi.fn(options => options.success({ address: { city: '北京' } })) })
    const wrapper = await render()
    await openCities(wrapper)
    await button(wrapper, '使用定位城市').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: '北京市' }))
    expect(wrapper.get('.filter-city-label').text()).toBe('北京')
    expect(wrapper.find('.city-picker-overlay').exists()).toBe(false)
    wrapper.unmount()
  })

  it('按省展开和收起不触发筛选，选中后按市查询并保留最近选择和所属省', async () => {
    Object.assign(uni, { setStorageSync: vi.fn() })
    const wrapper = await render()
    await openCities(wrapper)
    const picker = wrapper.get('.city-picker-overlay')
    const province = 'button[aria-label="展开浙江省"]'
    const expandedProvince = 'button[aria-label="收起浙江省"]'
    expect(picker.find('.city-picker-index').exists()).toBe(false)
    await picker.get(province).trigger('tap')
    expect(picker.findAll('.city-picker-row').map(row => row.text())).toContain('温州')
    await picker.get(expandedProvince).trigger('tap')
    expect(picker.findAll('.city-picker-row').some(row => row.text() === '温州')).toBe(false)
    expect(state.fetch).toHaveBeenCalledTimes(1)
    await picker.get(province).trigger('tap')
    await picker.findAll('.city-picker-row').find(row => row.text() === '温州')!.trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: '温州市' }))
    expect(uni.setStorageSync).toHaveBeenCalledWith('guard-find-city-history', ['温州市'])
    expect(wrapper.find('.city-picker-overlay').exists()).toBe(false)
    await openCities(wrapper)
    const reopened = wrapper.get('.city-picker-overlay')
    expect(reopened.find(expandedProvince).exists()).toBe(true)
    expect(reopened.get('.city-picker-row[aria-pressed="true"]').text()).toBe('温州')
    expect(reopened.text()).toContain('最近选择')
    wrapper.unmount()
  })

  it('按字母浏览可跳到对应城市分组，也能切回按省份', async () => {
    const wrapper = await render()
    await openCities(wrapper)
    await button(wrapper, '按字母').trigger('tap')
    const picker = wrapper.get('.city-picker-overlay')
    await picker.get('button[aria-label="跳到 H"]').trigger('tap')
    await flushPromises()
    const target = picker.get('.city-picker-scroll').attributes('scroll-into-view')
    expect(target).toBeTruthy()
    expect(picker.get(`#${target}`).text()).toContain('杭州')
    await button(wrapper, '按省份').trigger('tap')
    expect(picker.find('.city-picker-index').exists()).toBe(false)
    expect(picker.find('button[aria-label="展开浙江省"]').exists()).toBe(true)
    expect(state.fetch).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('搜索城市时只显示匹配项，选中后再次打开会恢复城市列表', async () => {
    const wrapper = await render()
    await openCities(wrapper)
    const picker = wrapper.get('.city-picker-overlay')
    const search = picker.get('input[aria-label="搜索城市"]')
    await search.setValue('未收录城市')
    expect(picker.text()).toContain('没有找到匹配城市')
    expect(picker.find('.city-picker-index').exists()).toBe(false)
    await picker.get('[aria-label="清除城市搜索"]').trigger('tap')
    expect(picker.text()).toContain('热门城市')
    await picker.get('button[aria-label="展开浙江省"]').trigger('tap')
    await search.setValue('江苏')
    expect(picker.findAll('.city-picker-row').map(row => row.text())).toEqual(['苏州'])
    await search.setValue('州')
    const matches = picker.findAll('.city-picker-row')
    expect(matches.map(row => row.text()).sort()).toEqual(['杭州', '温州', '苏州'].sort())
    expect(picker.text()).not.toContain('热门城市')
    await matches.find(row => row.text() === '苏州')!.trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: '苏州市' }))
    await openCities(wrapper)
    const reopened = wrapper.get('.city-picker-overlay')
    expect(reopened.get('input').element.value).toBe('')
    expect(reopened.get('.city-picker-row[aria-pressed="true"]').text()).toBe('苏州')
    expect(reopened.find('button[aria-label="收起江苏省"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('空列表点开位置时渲染选择框，弹层上沿跟随筛选栏直到吸顶', async () => {
    state.fetch.mockResolvedValue({ list: [], total: 0 })
    const wrapper = await render()
    await button(wrapper, '位置').trigger('tap')
    await flushPromises()
    const overlay = wrapper.get('.filter-overlay')
    expect(overlay.get('.location-panel').text()).toContain('区域')
    expect(overlay.get('.filter-actions').text()).toContain('确定')
    expect(overlay.attributes('style')).toContain('top: 512px')
    state.scroll?.({ scrollTop: 380 })
    await wrapper.vm.$nextTick()
    expect(overlay.attributes('style')).toContain('top: 160px')
    wrapper.unmount()
  })

  it('五个面板在筛选栏下切换，关闭和点击蒙层取消未提交修改', async () => {
    const wrapper = await render()
    const layout = button(wrapper, '户型')
    await layout.trigger('tap')
    expect(layout.classes()).toContain('is-open')
    expect(wrapper.get('.filter-area .filter-panel').text()).toContain('居室')
    await button(wrapper, '2居').trigger('tap')
    await button(wrapper, '租金').trigger('tap')
    expect(wrapper.findAll('.filter-panel')).toHaveLength(1)
    expect(layout.attributes('aria-expanded')).toBe('false')
    await button(wrapper, '2000-3000').trigger('tap')
    await wrapper.get('.filter-mask').trigger('tap')
    expect(wrapper.find('.filter-panel').exists()).toBe(false)
    await layout.trigger('tap')
    expect(button(wrapper, '2居').attributes('aria-pressed')).toBe('false')
    await layout.trigger('tap')
    expect(state.fetch).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('切换区域和地铁时互斥，确认后翻页沿用线路和站点', async () => {
    const wrapper = await render()
    const location = wrapper.get('[aria-label="选择城市"]')
    await location.trigger('tap')
    await button(wrapper, '浦东新区').trigger('tap')
    await button(wrapper, '陆家嘴').trigger('tap')
    expect(state.fetch).toHaveBeenCalledTimes(1)
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: '上海市', district: '浦东新区', neighborhood: '陆家嘴' }))
    await location.trigger('tap')
    await button(wrapper, '地铁').trigger('tap')
    await button(wrapper, '1号线').trigger('tap')
    await button(wrapper, '莘庄').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await flushPromises()
    state.more?.()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 2,
      city: '上海市',
      district: undefined,
      neighborhood: undefined,
      metroLine: '1号线',
      metroStation: '莘庄',
    }))
    await location.trigger('tap')
    await button(wrapper, '重置').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: undefined, metroLine: undefined, metroStation: undefined }))
    wrapper.unmount()
  })

  it('排序五项点选即生效，重新打开标记已选项', async () => {
    const wrapper = await render()
    const sort = wrapper.get('[aria-label="选择房源排序"]')
    for (const [label, value] of [['价格从低到高', 'priceAsc'], ['价格从高到低', 'priceDesc'], ['面积从小到大', 'areaAsc'], ['面积从大到小', 'areaDesc'], ['最新发布', 'newest']]) {
      await sort.trigger('tap')
      expect(wrapper.find('.filter-actions').exists()).toBe(false)
      await button(wrapper, label).trigger('tap')
      expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, sort: value }))
      expect(wrapper.find('.sort-options').exists()).toBe(false)
      await sort.trigger('tap')
      expect(wrapper.get('.sort-option.selected').text()).toBe(label)
      await sort.trigger('tap')
    }
    wrapper.unmount()
  })

  it('标题栏只显示品牌，唯一的位置入口随筛选栏吸顶，选城弹层独立滚动', async () => {
    const wrapper = await render()
    const header = wrapper.get('.wechat-header')
    const citySelector = 'button[aria-label="选择城市"]'
    const city = wrapper.get('.filter-row').get(citySelector)
    expect(header.classes()).toContain('is-transparent')
    expect(header.text()).toBe('泊之湾')
    expect(header.find('button').exists()).toBe(false)
    expect(header.get('.wechat-header-title + .wechat-inline-art').attributes('src')).toMatch(/\/3d\/wanwan\.png$/)
    expect(city.get('.filter-city-label').text()).toBe('位置')
    expect(wrapper.get('.home-content > :first-child').classes()).toContain('search-box')
    state.scroll?.({ scrollTop: 351 })
    await wrapper.vm.$nextTick()
    expect(header.classes()).toContain('is-translucent')
    expect(wrapper.findAll(citySelector)).toHaveLength(1)
    expect(wrapper.get(citySelector).element).toBe(city.element)
    expect(wrapper.get('.filter-area').classes()).not.toContain('is-sticky')
    state.scroll?.({ scrollTop: 352 })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.filter-slot').classes()).toContain('is-sticky')
    expect(wrapper.get('.filter-area').classes()).toContain('is-sticky')
    await city.trigger('tap')
    await wrapper.get('[aria-label="切换城市"]').trigger('tap')
    expect(city.attributes('aria-expanded')).toBe('true')
    const picker = wrapper.get('.city-picker-overlay')
    const pickerHeader = picker.get('.wechat-header')
    expect(pickerHeader.classes()).toContain('is-transparent')
    expect(pickerHeader.get('.wechat-header-title').text()).toBe('选择城市')
    const list = picker.get('.city-picker-scroll')
    for (const scrollTop of [1, 0]) {
      list.element.dispatchEvent(new CustomEvent('scroll', { detail: { scrollTop } }))
      await wrapper.vm.$nextTick()
      expect(picker.get('.wechat-header').element).toBe(pickerHeader.element)
      expect(pickerHeader.classes()).toContain(scrollTop ? 'is-translucent' : 'is-transparent')
      expect(header.classes()).toContain('is-translucent')
    }
    await pickerHeader.get('button').trigger('tap')
    expect(wrapper.find('.city-picker-overlay').exists()).toBe(false)
    await wrapper.get('[aria-label="切换城市"]').trigger('tap')
    await button(wrapper, '上海').trigger('tap')
    await flushPromises()
    expect(city.get('.filter-city-label').text()).toBe('上海')
    expect(header.text()).toBe('泊之湾')
    expect(city.attributes('aria-expanded')).toBe('false')
    state.scroll?.({ scrollTop: 0 })
    await wrapper.vm.$nextTick()
    expect(header.classes()).toContain('is-transparent')
    expect(wrapper.get('.wechat-header').element).toBe(header.element)
    expect(wrapper.get(citySelector).element).toBe(city.element)
    expect(wrapper.get('.filter-slot').classes()).not.toContain('is-sticky')
    expect(wrapper.get('.filter-area').classes()).not.toContain('is-sticky')
    wrapper.unmount()
  })

  it('分页只使用已提交条件，不使用尚未搜索的文字', async () => {
    const wrapper = await render()
    await wrapper.get('input[aria-label="房源关键词"]').setValue('未提交')
    state.more?.()
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, keyword: undefined }))
    await wrapper.get('[aria-label="搜索房源"]').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: '未提交' }))
    wrapper.unmount()
  })

  it('自定义租金校验失败时保留列表，快捷价格可覆盖手输区间', async () => {
    const wrapper = await render()
    await button(wrapper, '租金').trigger('tap')
    expect(wrapper.findAll('.price-grid .choice')).toHaveLength(11)
    await wrapper.get('input[aria-label="最低价格"]').setValue('4000')
    await wrapper.get('input[aria-label="最高价格"]').setValue('2000')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('最低价格不能高于最高价格')
    expect(wrapper.text()).toContain('房源1')
    await button(wrapper, '1000-2000').trigger('tap')
    expect(wrapper.find('.filter-error').exists()).toBe(false)
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ minPrice: 1000, maxPrice: 2000, priceType: 'rent', priceUnit: 'month' }))
    wrapper.unmount()
  })

  it('户型与租金组合，单独清除租金后保留合租、居室、朝向和面积', async () => {
    const wrapper = await render()
    await button(wrapper, '户型').trigger('tap')
    await button(wrapper, '合租').trigger('tap')
    expect(wrapper.get('.confirm').text()).toContain('(1)')
    await button(wrapper, '5居+').trigger('tap')
    await button(wrapper, '南北').trigger('tap')
    await button(wrapper, '30-50㎡').trigger('tap')
    expect(wrapper.get('.confirm').text()).toContain('(4)')
    await wrapper.get('.confirm').trigger('tap')
    const filters = { roomCount: 5, rentalMode: 'shared', orientation: '南北', minArea: 30, maxArea: 50, priceUnit: 'month' }
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining(filters))
    await button(wrapper, '租金').trigger('tap')
    await wrapper.get('input[aria-label="最低价格"]').setValue('0')
    await wrapper.get('input[aria-label="最高价格"]').setValue('2975.50')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ ...filters, minPrice: 0, maxPrice: 2975.5 }))
    await button(wrapper, '租金').trigger('tap')
    await button(wrapper, '重置').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ ...filters, minPrice: undefined, maxPrice: undefined }))
    wrapper.unmount()
  })

  it('更多面板跨分类保留楼层、多个亮点和随时入住，取消修改后仍按原条件查询', async () => {
    const wrapper = await render()
    await button(wrapper, '更多').trigger('tap')
    await button(wrapper, '高楼层').trigger('tap')
    await button(wrapper, '亮点').trigger('tap')
    await button(wrapper, '地暖').trigger('tap')
    await button(wrapper, '带阳台').trigger('tap')
    await button(wrapper, '入住时间').trigger('tap')
    await button(wrapper, '随时入住').trigger('tap')
    expect(wrapper.get('.confirm').text()).toContain('(4)')
    await wrapper.get('.confirm').trigger('tap')
    const expected = { floorLevel: 'high', highlights: '地暖,带阳台', availableWithinDays: 0 }
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining(expected))
    await button(wrapper, '更多').trigger('tap')
    await button(wrapper, '亮点').trigger('tap')
    await button(wrapper, '地暖').trigger('tap')
    await wrapper.get('.filter-mask').trigger('tap')
    await wrapper.get('[aria-label="搜索房源"]').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining(expected))
    await button(wrapper, '更多').trigger('tap')
    await button(wrapper, '重置').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ floorLevel: undefined, highlights: undefined, availableWithinDays: undefined }))
    wrapper.unmount()
  })

  it('旧查询返回时不会覆盖新的搜索结果', async () => {
    const wrapper = await render()
    let resolveOld!: (result: { list: Property[], total: number }) => void
    state.fetch.mockImplementationOnce(() => new Promise((resolve) => {
      resolveOld = resolve
    }))
    await wrapper.get('input[aria-label="房源关键词"]').setValue('旧查询')
    await wrapper.get('[aria-label="搜索房源"]').trigger('tap')
    state.fetch.mockResolvedValueOnce({ list: [property('新')], total: 1 })
    await wrapper.get('input[aria-label="房源关键词"]').setValue('新查询')
    await wrapper.get('[aria-label="搜索房源"]').trigger('tap')
    await flushPromises()
    resolveOld({ list: [property('旧')], total: 1 })
    await flushPromises()
    expect(wrapper.text()).toContain('房源新')
    expect(wrapper.text()).not.toContain('房源旧')
    wrapper.unmount()
  })

  it('空结果支持返回全部房源，网络失败支持重试', async () => {
    state.fetch.mockResolvedValueOnce({ list: [], total: 0 })
    const wrapper = await render()
    expect(wrapper.text()).toContain('房源还在准备中')
    state.fetch.mockRejectedValueOnce(new Error('network'))
    await wrapper.get('input[aria-label="房源关键词"]').setValue('查询')
    await wrapper.get('[aria-label="搜索房源"]').trigger('tap')
    await flushPromises()
    expect(wrapper.text()).toContain('房源加载失败')
    state.fetch.mockResolvedValueOnce({ list: [], total: 0 })
    await button(wrapper, '重新加载').trigger('tap')
    await flushPromises()
    expect(wrapper.text()).toContain('没有找到符合条件的房源')
    await button(wrapper, '查看全部房源').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: undefined }))
    wrapper.unmount()
  })

  it('短租、单间和公寓仍可筛选，切换计价单位清除旧价格', async () => {
    const wrapper = await render()
    await button(wrapper, '租金').trigger('tap')
    await button(wrapper, '5000-8000').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    await button(wrapper, '户型').trigger('tap')
    await button(wrapper, '民宿短租').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ rentalMode: 'short', priceUnit: 'day', minPrice: undefined }))
    await button(wrapper, '租金').trigger('tap')
    expect(wrapper.get('.price-inputs').text()).toContain('元/天')
    await button(wrapper, '100-200').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ minPrice: 100, maxPrice: 200, priceUnit: 'day' }))
    await button(wrapper, '户型').trigger('tap')
    await button(wrapper, '单间').trigger('tap')
    await button(wrapper, '公寓').trigger('tap')
    await wrapper.get('.confirm').trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ propertyType: 'apartment', rentalMode: 'room', priceUnit: 'month', minPrice: undefined }))
    wrapper.unmount()
  })

  it('默认隐藏快捷入口和横幅，搜索框下直接显示一行五项筛选', async () => {
    const wrapper = await render()
    expect(wrapper.find('.secondary-home-content').exists()).toBe(false)
    expect(wrapper.find('.type-tabs').exists()).toBe(false)
    const slot = wrapper.get('.search-box + .filter-slot')
    expect(slot.findAll('.filter-row')).toHaveLength(1)
    expect(slot.findAll('.filter-row .filter-button').map(item => item.text())).toEqual(['位置', '户型', '租金', '更多', '排序'])
    expect(wrapper.text()).toContain('房源1')
    expect(state.home).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('房源推荐请求真实推荐筛选，活动和客服可导航', async () => {
    vi.stubEnv('VITE_SHOW_HOME_PROMOTIONS', 'true')
    const wrapper = await render()
    await button(wrapper, '房源推荐').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ recommended: true }))
    await button(wrapper, '更多服务').trigger('tap')
    await button(wrapper, '优惠活动').trigger('tap')
    expect(uni.navigateTo).toHaveBeenLastCalledWith({ url: '/pages/property/activities' })
    await button(wrapper, '客服中心').trigger('tap')
    expect(uni.navigateTo).toHaveBeenLastCalledWith({ url: '/pages/message/support' })
    wrapper.unmount()
  })

  it('首页静默加载运营信息，主动咨询时可重试并反馈电话配置状态', async () => {
    vi.stubEnv('VITE_SHOW_HOME_PROMOTIONS', 'true')
    state.home.mockRejectedValueOnce(new Error('network'))
    const wrapper = await render()
    expect(state.home).toHaveBeenCalledWith({ hideErrorToast: true })
    expect(wrapper.text()).not.toContain('运营信息加载失败')
    expect(wrapper.text()).toContain('房源1')
    await button(wrapper, '更多服务').trigger('tap')
    await button(wrapper, '电话咨询').trigger('tap')
    await flushPromises()
    expect(state.home).toHaveBeenCalledTimes(2)
    expect(uni.showToast).toHaveBeenCalledWith(expect.objectContaining({ title: '咨询信息加载失败，请重试' }))
    await button(wrapper, '电话咨询').trigger('tap')
    expect(uni.showModal).toHaveBeenCalledWith(expect.objectContaining({ title: '电话暂未配置' }))
    expect(uni.makePhoneCall).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('横幅按后台配置跳转活动详情', async () => {
    vi.stubEnv('VITE_SHOW_HOME_PROMOTIONS', 'true')
    state.home.mockResolvedValueOnce({ supportPhone: null, serviceHours: null, activities: [], banners: [{ id: 'spring', title: '测试活动', subtitle: null, imageUrl: null, enabled: true, targetType: 'activity', targetId: 'spring' }] })
    const wrapper = await render()
    await wrapper.get('button[aria-label="测试活动"]').trigger('tap')
    expect(uni.navigateTo).toHaveBeenLastCalledWith({ url: '/pages/property/activities?id=spring' })
    wrapper.unmount()
  })
})
