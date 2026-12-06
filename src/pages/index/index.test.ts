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
async function render() {
  const page = { $mpType: 'page' }
  const wrapper = mount(IndexPage, {
    global: {
      provide: pageHeaderScrollMixin.provide.call(page),
      stubs: {
        'scroll-view': { template: '<div><slot /></div>' },
        'picker': { template: '<div class="picker-stub"><slot /></div>' },
        'swiper': { template: '<div><slot /></div>' },
        'swiper-item': { template: '<div><slot /></div>' },
        'wd-popup': { props: ['modelValue'], template: '<div v-if="modelValue"><slot /></div>' },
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
afterEach(() => vi.unstubAllGlobals())

describe('首页搜索与分页', () => {
  it('定位仅由用户发起，坐标无城市时可以手选，迟到的定位不覆盖手选结果', async () => {
    const getLocation = vi.fn()
    Object.assign(uni, { getLocation })
    const wrapper = await render()
    expect(getLocation).not.toHaveBeenCalled()
    const selectCity = wrapper.get('.filter-button[aria-label="选择城市"]')
    expect(selectCity.text()).toContain('不限城市')
    await selectCity.trigger('tap')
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
    await selectCity.trigger('tap')
    await button(wrapper, '不限城市').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ city: undefined }))
    expect(selectCity.text()).toContain('不限城市')
    wrapper.unmount()
  })

  it('定位地址匹配行政区后按同一城市展示并请求房源', async () => {
    Object.assign(uni, { getLocation: vi.fn(options => options.success({ address: { city: '北京' } })) })
    const wrapper = await render()
    await wrapper.get('.filter-button[aria-label="选择城市"]').trigger('tap')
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
    const open = wrapper.get('.filter-button[aria-label="选择城市"]')
    await open.trigger('tap')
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
    await open.trigger('tap')
    const reopened = wrapper.get('.city-picker-overlay')
    expect(reopened.find(expandedProvince).exists()).toBe(true)
    expect(reopened.get('.city-picker-row[aria-pressed="true"]').text()).toBe('温州')
    expect(reopened.text()).toContain('最近选择')
    wrapper.unmount()
  })

  it('按字母浏览可跳到对应城市分组，也能切回按省份', async () => {
    const wrapper = await render()
    await wrapper.get('.filter-button[aria-label="选择城市"]').trigger('tap')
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
    const open = wrapper.get('.filter-button[aria-label="选择城市"]')
    await open.trigger('tap')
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
    await open.trigger('tap')
    const reopened = wrapper.get('.city-picker-overlay')
    expect(reopened.get('input').element.value).toBe('')
    expect(reopened.get('.city-picker-row[aria-pressed="true"]').text()).toBe('苏州')
    expect(reopened.find('button[aria-label="收起江苏省"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it('排序文案和整套高亮随已提交的查询和重置更新', async () => {
    const wrapper = await render()
    const sort = wrapper.get('[aria-label="选择房源排序"]')
    const whole = button(wrapper, '整套')
    expect(sort.text()).toContain('最新发布')
    expect(whole.attributes('aria-pressed')).toBe('false')
    await whole.trigger('tap')
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ rentalMode: 'whole' }))
    expect(whole.attributes('aria-pressed')).toBe('true')
    await wrapper.get('.sort-picker').trigger('change', { detail: { value: 1 } })
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ sort: 'priceAsc' }))
    expect(sort.text()).toContain('价格从低到高')
    expect(wrapper.find('.active-filters').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('重置筛选')
    await wrapper.get('[aria-label="筛选价格和租赁方式"]').trigger('tap')
    await button(wrapper, '重置').trigger('tap')
    await button(wrapper, '应用筛选').trigger('tap')
    expect(sort.text()).toContain('最新发布')
    expect(whole.attributes('aria-pressed')).toBe('false')
    wrapper.unmount()
  })

  it('首页从首屏到回顶使用同一个可选城的标题栏，筛选到达栏底时吸顶', async () => {
    const wrapper = await render()
    const header = wrapper.get('.wechat-header')
    const citySelector = 'button[aria-label="更换首页城市"]'
    const city = header.get(citySelector)
    expect(header.classes()).toContain('is-transparent')
    expect(header.get('.wechat-header-title').text()).toBe('泊之湾')
    expect(header.get('.wechat-header-title + .wechat-inline-art').attributes('src')).toMatch(/\/3d\/wanwan\.png$/)
    expect(city.text()).toBe('不限城市')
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
    await city.trigger('tap')
    await button(wrapper, '上海').trigger('tap')
    await flushPromises()
    expect(city.text()).toBe('上海')
    expect(city.attributes('aria-expanded')).toBe('false')
    state.scroll?.({ scrollTop: 0 })
    await wrapper.vm.$nextTick()
    expect(header.classes()).toContain('is-transparent')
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
    await button(wrapper, '搜索').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: '未提交' }))
    wrapper.unmount()
  })

  it('反向价格区间保留现有列表并显示错误', async () => {
    const wrapper = await render()
    await wrapper.get('[aria-label="筛选价格和租赁方式"]').trigger('tap')
    await wrapper.get('input[aria-label="最低价格"]').setValue('4000')
    await wrapper.get('input[aria-label="最高价格"]').setValue('2000')
    await button(wrapper, '应用筛选').trigger('tap')
    expect(state.fetch).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('最低价格不能高于最高价格')
    expect(wrapper.text()).toContain('房源1')
    wrapper.unmount()
  })

  it('组合筛选后重置所有条件与排序', async () => {
    const wrapper = await render()
    await wrapper.get('.sort-picker').trigger('change', { detail: { value: 2 } })
    await wrapper.get('input[aria-label="房源关键词"]').setValue(' 泊之湾 ')
    await wrapper.get('[aria-label="筛选价格和租赁方式"]').trigger('tap')
    await wrapper.get('input[aria-label="城市筛选"]').setValue('上海')
    await wrapper.get('input[aria-label="最低价格"]').setValue('0')
    await button(wrapper, '应用筛选').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: '泊之湾', city: '上海', minPrice: 0, sort: 'priceDesc' }))
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    await wrapper.get('[aria-label="筛选价格和租赁方式"]').trigger('tap')
    const callsBeforeReset = state.fetch.mock.calls.length
    await button(wrapper, '重置').trigger('tap')
    expect(state.fetch).toHaveBeenCalledTimes(callsBeforeReset)
    await button(wrapper, '应用筛选').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: undefined, city: undefined, minPrice: undefined, sort: 'newest' }))
    wrapper.unmount()
  })

  it('筛选面板独立于筛选栏，关闭时放弃未应用的条件', async () => {
    const wrapper = await render()
    const trigger = wrapper.get('[aria-label="筛选价格和租赁方式"]')
    await trigger.trigger('tap')
    expect(trigger.attributes('aria-expanded')).toBe('true')
    expect(wrapper.get('.filter-slot').find('[role="dialog"]').exists()).toBe(false)
    expect(uni.pageScrollTo).not.toHaveBeenCalled()
    await wrapper.get('.filter-price-picker').trigger('change', { detail: { value: 1 } })
    expect(wrapper.get('[aria-label="选择租售类型"]').text()).toBe('出租')
    await wrapper.get('input[aria-label="城市筛选"]').setValue('上海')
    expect(state.fetch).toHaveBeenCalledTimes(1)
    await wrapper.get('[aria-label="关闭筛选"]').trigger('tap')
    expect(wrapper.find('[role="dialog"]').exists()).toBe(false)
    await trigger.trigger('tap')
    expect(wrapper.get('[aria-label="选择租售类型"]').text()).toBe('全部租售')
    expect(wrapper.get<HTMLInputElement>('input[aria-label="城市筛选"]').element.value).toBe('')
    wrapper.unmount()
  })

  it('旧查询返回时不会覆盖新的搜索结果', async () => {
    const wrapper = await render()
    let resolveOld!: (result: { list: Property[], total: number }) => void
    state.fetch.mockImplementationOnce(() => new Promise((resolve) => {
      resolveOld = resolve
    }))
    await wrapper.get('input[aria-label="房源关键词"]').setValue('旧查询')
    await button(wrapper, '搜索').trigger('tap')
    state.fetch.mockResolvedValueOnce({ list: [property('新')], total: 1 })
    await wrapper.get('input[aria-label="房源关键词"]').setValue('新查询')
    await button(wrapper, '搜索').trigger('tap')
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
    await button(wrapper, '搜索').trigger('tap')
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

  it('单间和短租使用独立筛选并清除旧价格区间', async () => {
    const wrapper = await render()
    await wrapper.get('[aria-label="筛选价格和租赁方式"]').trigger('tap')
    await wrapper.get('input[aria-label="最低价格"]').setValue('5000')
    await button(wrapper, '应用筛选').trigger('tap')
    await button(wrapper, '民宿短租').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ rentalMode: 'short', priceUnit: 'day', priceType: 'rent', minPrice: undefined }))
    await button(wrapper, '单间').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ rentalMode: 'room', priceUnit: 'month' }))
    wrapper.unmount()
  })

  it('房源推荐请求真实推荐筛选，活动和客服可导航', async () => {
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
    state.home.mockResolvedValueOnce({ supportPhone: null, serviceHours: null, activities: [], banners: [{ id: 'spring', title: '测试活动', subtitle: null, imageUrl: null, enabled: true, targetType: 'activity', targetId: 'spring' }] })
    const wrapper = await render()
    await wrapper.get('button[aria-label="测试活动"]').trigger('tap')
    expect(uni.navigateTo).toHaveBeenLastCalledWith({ url: '/pages/property/activities?id=spring' })
    wrapper.unmount()
  })
})
