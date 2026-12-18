import mixin from '@/mixins/signedChallengeLogin'
import fs from 'fs'
import path from 'path'

describe('signedChallengeLogin.startPostingSession', () => {
  beforeEach(() => localStorage.clear())

  it('stores the session and keeps the posting key in memory for signing', () => {
    const vm = { $store: { commit: jest.fn() } }
    mixin.methods.startPostingSession.call(vm, { token: 'jwt', userdata: { name: 'newbie' } }, '5Kposting')
    expect(localStorage.getItem('access_token')).toBe('jwt')
    expect(localStorage.getItem('actiToken')).toBe('jwt')
    expect(localStorage.getItem('std_login')).toBe('true')
    expect(localStorage.getItem('std_login_name')).toBe('newbie')
    expect(localStorage.getItem('acti_login_method')).toBe('')
    expect(vm.$store.commit).toHaveBeenCalledWith('setChatPostingKey', '5Kposting')
    expect(vm.$store.commit).toHaveBeenCalledWith('setStdLoginUser', true)
    expect(vm.$store.commit).toHaveBeenCalledWith('steemconnect/login', { account: { name: 'newbie' } })
    // the key itself is never written to localStorage here
    expect(Object.keys(localStorage).map((k) => localStorage.getItem(k))).not.toContain('5Kposting')
  })

  it('pages/login.vue uses it (one implementation for login and signup)', () => {
    const src = fs.readFileSync(path.join(__dirname, '../../../pages/login.vue'), 'utf8')
    expect(src).toContain('this.startPostingSession(json, postingKey);')
  })
})
