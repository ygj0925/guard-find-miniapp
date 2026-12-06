import type { PropertyFilterDraft } from './propertyFilters'
import { stringifyQuery } from '@/http/tools/queryString'
import { buildPropertyFilters, defaultPropertyFilters, PROPERTY_HIGHLIGHTS } from './propertyFilters'

describe('房源搜索条件', () => {
  it('默认不提交全部筛选值，保留最新排序', () => {
    const draft = defaultPropertyFilters()
    expect(stringifyQuery(buildPropertyFilters(draft))).toBe('sort=newest')
    draft.highlights.push('带阳台')
    expect(defaultPropertyFilters().highlights).toEqual([])
  })

  it('保留区域和板块，单独指定地铁站时无须选择线路', () => {
    const draft = { ...defaultPropertyFilters(), city: ' 上海 ', district: ' 黄浦区 ', neighborhood: ' 外滩 ' }
    expect(buildPropertyFilters(draft)).toMatchObject({ city: '上海', district: '黄浦区', neighborhood: '外滩' })
    const subway = { ...defaultPropertyFilters(), metroStation: ' 人民广场 ' }
    expect(buildPropertyFilters(subway)).toMatchObject({ metroLine: undefined, metroStation: '人民广场' })
    expect(buildPropertyFilters({ ...subway, metroLine: ' 1号线 ' }).metroLine).toBe('1号线')
  })

  it('数字参数保留五室以上和当天入住，房源亮点合并为一个查询参数', () => {
    const draft: PropertyFilterDraft = {
      ...defaultPropertyFilters(),
      roomCount: 5,
      minArea: ' 0 ',
      maxArea: '999999.99',
      orientation: ' 南北 ',
      floorLevel: 'middle',
      highlights: ['带阳台', ' 近地铁 ', '带阳台', ' '],
      availableWithinDays: 0,
      sort: 'areaAsc',
    }
    const result = buildPropertyFilters(draft)
    draft.highlights.push('地暖')
    expect(result).toMatchObject({
      roomCount: 5,
      minArea: 0,
      maxArea: 999999.99,
      orientation: '南北',
      floorLevel: 'middle',
      highlights: '带阳台,近地铁',
      availableWithinDays: 0,
      sort: 'areaAsc',
    })
    const query = new URLSearchParams(stringifyQuery(result))
    expect(query.getAll('highlights')).toEqual(['带阳台,近地铁'])
    expect(query.get('availableWithinDays')).toBe('0')
  })

  it('支持单边面积、相等的面积范围和面积降序', () => {
    const draft = { ...defaultPropertyFilters(), minArea: '61.50', sort: 'areaDesc' as const }
    expect(buildPropertyFilters(draft)).toMatchObject({ minArea: 61.5, maxArea: undefined, sort: 'areaDesc' })
    expect(buildPropertyFilters({ ...draft, maxArea: '61.5' }).maxArea).toBe(61.5)
    expect(() => buildPropertyFilters({ ...draft, maxArea: '61.49' })).toThrow('最小面积不能大于最大面积')
  })

  it.each(['-1', '0.000', '1000000', '1e2', '50㎡'])('拒绝无效面积 %s', (maxArea) => {
    expect(() => buildPropertyFilters({ ...defaultPropertyFilters(), maxArea })).toThrow('面积')
  })

  it.each(['city', 'district', 'neighborhood', 'metroLine', 'metroStation'])('限制位置字段 %s 长度', (field) => {
    expect(() => buildPropertyFilters({ ...defaultPropertyFilters(), [field]: '城'.repeat(51) })).toThrow('最多50个字')
  })

  it.each([0, 1.5, 6])('拒绝无效室数 %s', (roomCount) => {
    expect(() => buildPropertyFilters({ ...defaultPropertyFilters(), roomCount })).toThrow('居室数量')
  })

  it.each([0, 10, 30, 60])('接受可选入住天数 %s', (availableWithinDays) => {
    expect(buildPropertyFilters({ ...defaultPropertyFilters(), availableWithinDays }).availableWithinDays).toBe(availableWithinDays)
  })

  it('限定入住时间、楼层、朝向和亮点的取值', () => {
    const draft = defaultPropertyFilters()
    expect(() => buildPropertyFilters({ ...draft, availableWithinDays: 7 })).toThrow('入住时间')
    expect(() => buildPropertyFilters({ ...draft, floorLevel: 'top' as PropertyFilterDraft['floorLevel'] })).toThrow('楼层')
    expect(() => buildPropertyFilters({ ...draft, orientation: '未知' })).toThrow('朝向')
    expect(() => buildPropertyFilters({ ...draft, highlights: ['地暖,带阳台'] })).toThrow('房源亮点')
    expect(buildPropertyFilters({ ...draft, highlights: PROPERTY_HIGHLIGHTS }).highlights).toBe('近地铁,拎包入住,允许养宠,独立卫浴,带阳台,家具齐全,地暖,有车位')
  })

  it('去除文字首尾空白，保留零价格和同价范围', () => {
    const result = buildPropertyFilters({ ...defaultPropertyFilters(), keyword: ' 泊之湾 ', city: ' 上海 ', minPrice: '0', maxPrice: '0' })
    expect(result).toMatchObject({ keyword: '泊之湾', city: '上海', minPrice: 0, maxPrice: 0 })
  })

  it('只在出租时提交租赁方式', () => {
    const draft = { ...defaultPropertyFilters(), priceType: 'rent' as const, rentalMode: 'whole' as const }
    expect(buildPropertyFilters(draft).rentalMode).toBe('whole')
    expect(buildPropertyFilters({ ...draft, priceType: 'sale' }).rentalMode).toBeUndefined()
  })

  it.each(['-1', '1e3', '12abc', '0.001', '10000000000', 'Infinity'])('拒绝无效金额 %s', (minPrice) => {
    expect(() => buildPropertyFilters({ ...defaultPropertyFilters(), minPrice })).toThrow('价格应为非负金额')
  })

  it('支持单边区间和两位小数', () => {
    expect(buildPropertyFilters({ ...defaultPropertyFilters(), maxPrice: '3000.50' })).toMatchObject({ minPrice: undefined, maxPrice: 3000.5 })
  })

  it('区间反向时不发起查询', () => {
    expect(() => buildPropertyFilters({ ...defaultPropertyFilters(), minPrice: '4000', maxPrice: '3000' })).toThrow('最低价格不能高于最高价格')
  })

  it('限制文字长度', () => {
    expect(() => buildPropertyFilters({ ...defaultPropertyFilters(), keyword: 'a'.repeat(65) })).toThrow('最多64个字')
  })

  it('结果是查询快照，不随未提交的输入改变', () => {
    const draft = { ...defaultPropertyFilters(), keyword: '公寓', minPrice: '2000', sort: 'priceAsc' as const }
    const applied = buildPropertyFilters(draft)
    draft.keyword = '未搜索的内容'
    draft.minPrice = '5000'
    expect(applied).toMatchObject({ keyword: '公寓', minPrice: 2000, sort: 'priceAsc' })
  })
})
