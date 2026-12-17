import gadgetImageUrl from '~/utils/gadgetImage'

describe('gadgetImageUrl', () => {
  it('adds the site version so a release fetches fresh icons', () => {
    expect(gadgetImageUrl('water-v2.png', '1.14.86')).toBe('/img/gadgets/water-v2.png?v=1.14.86')
    expect(gadgetImageUrl('holiday-2026/skis.png', '1.14.86')).toBe('/img/gadgets/holiday-2026/skis.png?v=1.14.86')
  })

  it('encodes a name with spaces or brackets, so it cannot end the CSS url()', () => {
    expect(gadgetImageUrl('my icon (2).png', '1')).toBe('/img/gadgets/my%20icon%20%282%29.png?v=1')
  })

  it('works without a version, keeps full URLs, and gives nothing for no image', () => {
    expect(gadgetImageUrl('water-v2.png')).toBe('/img/gadgets/water-v2.png')
    expect(gadgetImageUrl('https://files.example/x.png', '1')).toBe('https://files.example/x.png')
    expect(gadgetImageUrl(null, '1')).toBe('')
  })
})
