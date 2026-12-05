import type { RegionNode } from '@/api/property'

const municipalityCodes = new Set([110000, 120000, 310000, 500000])

export interface RegionCityGroup {
  code: number
  name: string
  cities: string[]
}

export function regionCityGroups(tree: RegionNode[]): RegionCityGroup[] {
  const groups = new Map<number, { code: number, name: string, cities: Set<string> }>()
  for (const province of tree) {
    let group = groups.get(province.code)
    if (!group) {
      group = { code: province.code, name: province.name, cities: new Set<string>() }
      groups.set(province.code, group)
    }
    if (municipalityCodes.has(province.code) || !province.children?.length)
      group.cities.add(province.name)
    else
      province.children.forEach(city => group.cities.add(city.name))
  }
  return Array.from(groups.values(), ({ code, name, cities }) => ({ code, name, cities: [...cities] }))
}

export function regionCityNames(tree: RegionNode[]): string[] {
  return cityNamesFromGroups(regionCityGroups(tree))
}

export function cityNamesFromGroups(groups: RegionCityGroup[]): string[] {
  return [...new Set(groups.flatMap(group => group.cities))]
}

/** Keep official codes unchanged; duplicated nodes are presentation-only municipality/county columns. */
export function regionColumns(tree: RegionNode[]): RegionNode[] {
  return tree.map((province) => {
    const children = province.children || []
    if (municipalityCodes.has(province.code))
      return { ...province, children: [{ ...province, children }] }
    return { ...province, children: children.length ? children.map(city => ({ ...city, children: city.children?.length ? city.children : [{ ...city, children: [] }] })) : [{ ...province, children: [{ ...province, children: [] }] }] }
  })
}
