import type { Property } from '@/api/property'
import { flushPromises, mount } from '@vue/test-utils'
import { vi } from 'vitest'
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
  fetchRegionTree: vi.fn().mockResolvedValue([{ code: 110000, name: '北京市' }, { code: 310000, name: '上海市' }]),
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
  const wrapper = mount(IndexPage, {
    global: {
      stubs: { 'scroll-view': { template: '<div><slot /></div>' }, 'picker': { template: '<div class="picker-stub"><slot /></div>' }, 'swiper': { template: '<div><slot /></div>' }, 'swiper-item': { template: '<div><slot /></div>' } },
    },
  })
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
    await button(wrapper, '重置筛选').trigger('tap')
    expect(sort.text()).toContain('最新发布')
    expect(whole.attributes('aria-pressed')).toBe('false')
    wrapper.unmount()
  })

  it('头部只保留固定标题，小字单独一行，滚动时标题保持不变', async () => {
    const wrapper = await render()
    const header = wrapper.get('.home-sticky-header')
    expect(header.text()).toBe('泊之湾')
    expect(header.find('button').exists()).toBe(false)
    expect(header.find('.home-header-slogan').exists()).toBe(false)
    expect(wrapper.get('.home-content > .home-header-slogan').text()).toBe('投一处，安心住下。')
    expect(header.classes()).not.toContain('is-scrolled')
    state.scroll?.({ scrollTop: 80 })
    await wrapper.vm.$nextTick()
    expect(header.classes()).toContain('is-scrolled')
    expect(header.text()).toBe('泊之湾')
    expect(wrapper.get('.home-header-slogan').text()).toBe('投一处，安心住下。')
    expect(wrapper.get('.filter-slot').classes()).not.toContain('is-sticky')
    state.scroll?.({ scrollTop: 351 })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.filter-area').classes()).not.toContain('is-sticky')
    state.scroll?.({ scrollTop: 352 })
    await wrapper.vm.$nextTick()
    expect(wrapper.get('.filter-slot').classes()).toContain('is-sticky')
    expect(wrapper.get('.filter-area').classes()).toContain('is-sticky')
    state.scroll?.({ scrollTop: 0 })
    await wrapper.vm.$nextTick()
    expect(header.classes()).not.toContain('is-scrolled')
    expect(header.text()).toBe('泊之湾')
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
    await wrapper.get('input[aria-label="房源关键词"]').setValue(' 泊之湾 ')
    await wrapper.get('[aria-label="筛选价格和租赁方式"]').trigger('tap')
    await wrapper.get('input[aria-label="城市筛选"]').setValue('上海')
    await wrapper.get('input[aria-label="最低价格"]').setValue('0')
    await wrapper.get('.sort-picker').trigger('change', { detail: { value: 2 } })
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: '泊之湾', city: '上海', minPrice: 0, sort: 'priceDesc' }))
    await button(wrapper, '重置筛选').trigger('tap')
    await flushPromises()
    expect(state.fetch).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, keyword: undefined, city: undefined, minPrice: undefined, sort: 'newest' }))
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

  it('未配置电话不给出假号码，运营加载失败可重试', async () => {
    state.home.mockRejectedValueOnce(new Error('network'))
    const wrapper = await render()
    expect(wrapper.text()).toContain('运营信息加载失败')
    await button(wrapper, '重试').trigger('tap')
    await flushPromises()
    await button(wrapper, '更多服务').trigger('tap')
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
