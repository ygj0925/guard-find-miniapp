import { expect, it } from 'vitest'
import { regionCityGroups, regionCityNames, regionColumns } from './regions'

it('preserves official municipality codes while providing three picker columns', () => {
  const tree = [{ code: 110000, name: '北京市', children: [{ code: 110101, name: '东城区', children: [] }] }]
  const result = regionColumns(tree)
  expect(result[0].children[0].name).toBe('北京市')
  expect(result[0].children[0].children[0].code).toBe(110101)
  expect(tree[0].children[0].name).toBe('东城区')
})
it('keeps city-only and province-only official entries selectable without inventing codes', () => {
  const tree = [{ code: 810000, name: '香港特别行政区', children: [] }, { code: 440000, name: '广东省', children: [{ code: 441900, name: '东莞市', children: [] }] }]
  const result = regionColumns(tree)
  expect(result[0].children[0].children[0].code).toBe(810000)
  expect(result[1].children[0].children[0].code).toBe(441900)
  expect(regionCityNames(tree)).toEqual(['香港特别行政区', '东莞市'])
})
it('offers province-administered counties as cities without inventing intermediary codes', () => {
  expect(regionCityNames([{ code: 420000, name: '湖北省', children: [{ code: 429004, name: '仙桃市', children: [] }] }])).toEqual(['仙桃市'])
})

it('groups the selectable names by official province and municipality, preserving order and removing duplicates', () => {
  const hangzhou = { code: 330100, name: '杭州市', children: [{ code: 330102, name: '上城区', children: [] }] }
  const tree = [
    { code: 310000, name: '上海市', children: [{ code: 310101, name: '黄浦区', children: [] }] },
    { code: 330000, name: '浙江省', children: [hangzhou, hangzhou] },
    { code: 330000, name: '浙江省', children: [{ code: 330200, name: '宁波市', children: [] }] },
    { code: 710000, name: '台湾省', children: [] },
    { code: 810000, name: '香港特别行政区', children: [] },
    { code: 820000, name: '澳门特别行政区', children: [] },
  ]
  expect(regionCityGroups(tree)).toEqual([
    { code: 310000, name: '上海市', cities: ['上海市'] },
    { code: 330000, name: '浙江省', cities: ['杭州市', '宁波市'] },
    { code: 710000, name: '台湾省', cities: ['台湾省'] },
    { code: 810000, name: '香港特别行政区', cities: ['香港特别行政区'] },
    { code: 820000, name: '澳门特别行政区', cities: ['澳门特别行政区'] },
  ])
  expect(regionCityNames(tree)).toEqual(['上海市', '杭州市', '宁波市', '台湾省', '香港特别行政区', '澳门特别行政区'])
})
