/** Only call numbers explicitly published for guests by the business. */
export function dialPublicPhone(value?: string | null): boolean {
  const phoneNumber = value?.trim()
  if (!phoneNumber)
    return false
  uni.makePhoneCall({
    phoneNumber,
    fail: ({ errMsg }) => {
      if (!/cancel/i.test(errMsg || ''))
        uni.showToast({ title: '无法打开拨号，请检查设备的电话功能', icon: 'none' })
    },
  })
  return true
}
