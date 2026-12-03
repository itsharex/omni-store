import { describe, expect, it } from 'vitest'
import { getSsoTemplatePreset, SSO_ERROR_MESSAGES, SSO_TEMPLATES } from './sso'

describe('SSO template presets and errors', () => {
  it('provides all 7 requested presets with valid protocol defaults', () => {
    const ids = SSO_TEMPLATES.map((t) => t.id)
    expect(ids).toEqual(['casdoor', 'github', 'google', 'gitlab', 'authentik', 'keycloak', 'custom'])

    const github = getSsoTemplatePreset('github')
    expect(github.defaultType).toBe('oauth2')
    expect(github.oauth2.authUrl).toContain('github.com')
    expect(github.oauth2.userInfoUrl).toContain('api.github.com/user')
    expect(github.oauth2.identifierField).toBe('login')
    expect(github.oauth2.avatarField).toBe('avatar_url')

    const casdoor = getSsoTemplatePreset('casdoor')
    expect(casdoor.defaultType).toBe('oidc')
    expect(casdoor.oidc.scopes).toContain('openid')
    expect(casdoor.oidc.identifierField).toBe('preferred_username')
  })

  it('includes error messages for legacy and multi-provider SSO codes', () => {
    expect(SSO_ERROR_MESSAGES.oidc_identity_unbound).toBeTruthy()
    expect(SSO_ERROR_MESSAGES.sso_identifier_denied).toBeTruthy()
    expect(SSO_ERROR_MESSAGES.sso_provider_already_bound).toBeTruthy()
  })
})
