// Switching a gadget on/off: the bot's answer must stay on screen. The result panel renders
// only while `buyAttempt` is true, and these methods used to reset it as soon as the answer
// arrived, so every success and refusal vanished with the spinner (Frosty Friend test,
// 2026-12-18). A request that gets no usable answer must also say so.
const fs = require('fs')
const path = require('path')

const ROOT = path.join(__dirname, '../../..')
const method = (src, name, next) => {
  const start = src.indexOf(name)
  expect(start).toBeGreaterThan(-1)
  return src.slice(start, src.indexOf(next, start + name.length))
}

describe('gadget activation keeps its answer on screen', () => {
  const product = fs.readFileSync(path.join(ROOT, 'components/Product.vue'), 'utf8')
  const cart = fs.readFileSync(path.join(ROOT, 'components/CartModal.vue'), 'utf8')

  it.each([
    ['Product activateGadget', method(product, 'async activateGadget() {', 'async deactivateGadget() {')],
    ['Product deactivateGadget', method(product, 'async deactivateGadget() {', 'updateProPic() {')],
    ['Cart activateGadget', method(cart, 'async activateGadget() {', '\n\t  },')]
  ])('%s never hides the result panel, and reports a failed request', (_, body) => {
    expect(body).not.toMatch(/this\.buyAttempt\s*=\s*false/)
    expect(body).toMatch(/catch\s*\(err\)\s*\{[\s\S]*?this\.errorProceed = this\.\$t\('error_performing_operation'\)/)
  })

  it('the panel that shows the answer is the one gated on buyAttempt', () => {
    expect(product).toMatch(/v-if="buyAttempt">\s*<div v-if="buyInProgress && errorProceed == ''">[\s\S]{0,200}<div v-if="errorProceed != ''">\s*<span class="text-brand" v-html="this.errorProceed">/)
  })
})
