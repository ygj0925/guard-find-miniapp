const ossArtBaseUrl = 'https://xbzw-web.oss-cn-shanghai.aliyuncs.com/assats/3d'

export const rentalArt = {
  wanwan: `${ossArtBaseUrl}/wanwan.png`,
  calendar: `${ossArtBaseUrl}/calendar.png`,
  chat: `${ossArtBaseUrl}/chat.png`,
  location: `${ossArtBaseUrl}/location.png`,
  building: `${ossArtBaseUrl}/building.png`,
  notice: `${ossArtBaseUrl}/notice.png`,
  contract: `${ossArtBaseUrl}/contract.png`,
} as const

export type RentalArt = keyof typeof rentalArt
