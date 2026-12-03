import { apiFetch } from './client'
import type { PublicSsoProvider, UserSsoIdentity } from './auth'

// 多提供商单点登录（OIDC + OAuth2）前端 API（2.2.0），保留 2.1.0 单 OIDC 兼容接口。

export type SsoProviderType = 'oidc' | 'oauth2'

export type SsoTemplateId =
  | 'casdoor'
  | 'github'
  | 'google'
  | 'gitlab'
  | 'authentik'
  | 'keycloak'
  | 'custom'

export interface SsoTemplatePreset {
  id: SsoTemplateId
  label: string
  defaultType: SsoProviderType
  suggestedId: string
  suggestedName: string
  oidc: {
    issuer: string
    issuerPlaceholder: string
    scopes: string[]
    identifierField: string
    displayNameField: string
    emailField: string
    avatarField: string
  }
  oauth2: {
    authUrl: string
    tokenUrl: string
    userInfoUrl: string
    scopes: string[]
    identifierField: string
    displayNameField: string
    emailField: string
    avatarField: string
  }
}

export const SSO_TEMPLATES: readonly SsoTemplatePreset[] = [
  {
    id: 'casdoor',
    label: 'Casdoor',
    defaultType: 'oidc',
    suggestedId: 'casdoor',
    suggestedName: 'Casdoor',
    oidc: {
      issuer: '',
      issuerPlaceholder: 'https://casdoor.example.com',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
    oauth2: {
      authUrl: '',
      tokenUrl: '',
      userInfoUrl: '',
      scopes: ['read'],
      identifierField: 'name',
      displayNameField: 'displayName',
      emailField: 'email',
      avatarField: 'avatar',
    },
  },
  {
    id: 'github',
    label: 'GitHub',
    defaultType: 'oauth2',
    suggestedId: 'github',
    suggestedName: 'GitHub',
    oidc: {
      issuer: '',
      issuerPlaceholder: 'https://idp.example.com',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
    oauth2: {
      authUrl: 'https://github.com/login/oauth/authorize',
      tokenUrl: 'https://github.com/login/oauth/access_token',
      userInfoUrl: 'https://api.github.com/user',
      scopes: ['read:user', 'user:email'],
      identifierField: 'login',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'avatar_url',
    },
  },
  {
    id: 'google',
    label: 'Google',
    defaultType: 'oidc',
    suggestedId: 'google',
    suggestedName: 'Google',
    oidc: {
      issuer: 'https://accounts.google.com',
      issuerPlaceholder: 'https://accounts.google.com',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'email',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
    oauth2: {
      authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
      tokenUrl: 'https://oauth2.googleapis.com/token',
      userInfoUrl: 'https://openidconnect.googleapis.com/v1/userinfo',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'email',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
  },
  {
    id: 'gitlab',
    label: 'GitLab',
    defaultType: 'oidc',
    suggestedId: 'gitlab',
    suggestedName: 'GitLab',
    oidc: {
      issuer: 'https://gitlab.com',
      issuerPlaceholder: 'https://gitlab.example.com',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
    oauth2: {
      authUrl: 'https://gitlab.com/oauth/authorize',
      tokenUrl: 'https://gitlab.com/oauth/token',
      userInfoUrl: 'https://gitlab.com/api/v4/user',
      scopes: ['read_user'],
      identifierField: 'username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'avatar_url',
    },
  },
  {
    id: 'authentik',
    label: 'Authentik',
    defaultType: 'oidc',
    suggestedId: 'authentik',
    suggestedName: 'Authentik',
    oidc: {
      issuer: '',
      issuerPlaceholder: 'https://authentik.example.com/application/o/omnistore/',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
    oauth2: {
      authUrl: '',
      tokenUrl: '',
      userInfoUrl: '',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
  },
  {
    id: 'keycloak',
    label: 'Keycloak',
    defaultType: 'oidc',
    suggestedId: 'keycloak',
    suggestedName: 'Keycloak',
    oidc: {
      issuer: '',
      issuerPlaceholder: 'https://keycloak.example.com/realms/myrealm',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
    oauth2: {
      authUrl: '',
      tokenUrl: '',
      userInfoUrl: '',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
  },
  {
    id: 'custom',
    label: '自定义',
    defaultType: 'oidc',
    suggestedId: '',
    suggestedName: '',
    oidc: {
      issuer: '',
      issuerPlaceholder: 'https://idp.example.com',
      scopes: ['openid', 'profile', 'email'],
      identifierField: 'preferred_username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'picture',
    },
    oauth2: {
      authUrl: '',
      tokenUrl: '',
      userInfoUrl: '',
      scopes: ['profile', 'email'],
      identifierField: 'username',
      displayNameField: 'name',
      emailField: 'email',
      avatarField: 'avatar_url',
    },
  },
] as const

export function getSsoTemplatePreset(template: string): SsoTemplatePreset {
  return SSO_TEMPLATES.find((item) => item.id === template) ?? SSO_TEMPLATES[SSO_TEMPLATES.length - 1]
}

export interface SsoProvider {
  id: string
  name: string
  type: SsoProviderType
  template: SsoTemplateId
  enabled: boolean
  issuer: string
  client_id: string
  has_secret: boolean
  auth_url: string
  token_url: string
  user_info_url: string
  scopes: string[]
  identifier_field: string
  display_name_field: string
  email_field: string
  avatar_field: string
  identifier_filter: string
  auto_link_username: boolean
  auto_create_users: boolean
  sort_order: number
  redirect_uri: string
  bound_count: number
  created_at: string
  updated_at: string
}

export interface SsoProviderInput {
  id?: string
  name: string
  type: SsoProviderType
  template: SsoTemplateId
  enabled: boolean
  issuer?: string
  client_id: string
  /** 留空表示更新时保留已有密钥 */
  client_secret?: string
  auth_url?: string
  token_url?: string
  user_info_url?: string
  scopes?: string[]
  identifier_field?: string
  display_name_field?: string
  email_field?: string
  avatar_field?: string
  identifier_filter?: string
  auto_link_username: boolean
  auto_create_users: boolean
  sort_order?: number
}

export interface SsoProviderListResponse {
  items: SsoProvider[]
  total: number
  public_url: string
}

export interface SsoProbeInput {
  provider_id?: string
  type: SsoProviderType
  issuer?: string
  auth_url?: string
  token_url?: string
  user_info_url?: string
}

export interface SsoProbeResult {
  ok: boolean
  error?: string
  authorization_endpoint?: string
  token_endpoint?: string
  userinfo_endpoint?: string
}

export interface MySsoIdentitiesResponse {
  has_password: boolean
  providers: PublicSsoProvider[]
  identities: UserSsoIdentity[]
}

export async function adminListSsoProviders(): Promise<SsoProviderListResponse> {
  const data = await apiFetch<SsoProviderListResponse>('/api/v1/admin/sso/providers')
  return {
    items: data.items ?? [],
    total: data.total ?? 0,
    public_url: data.public_url ?? '',
  }
}

export async function adminCreateSsoProvider(input: SsoProviderInput): Promise<SsoProvider> {
  return apiFetch('/api/v1/admin/sso/providers', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function adminUpdateSsoProvider(id: string, input: SsoProviderInput): Promise<SsoProvider> {
  return apiFetch(`/api/v1/admin/sso/providers/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  })
}

export async function adminDeleteSsoProvider(id: string): Promise<void> {
  await apiFetch(`/api/v1/admin/sso/providers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export async function adminTestSsoProvider(input: SsoProbeInput): Promise<SsoProbeResult> {
  return apiFetch('/api/v1/admin/sso/providers/test', {
    method: 'POST',
    body: JSON.stringify(input),
  })
}

export async function fetchMySsoIdentities(): Promise<MySsoIdentitiesResponse> {
  const data = await apiFetch<MySsoIdentitiesResponse>('/api/v1/me/sso-identities')
  return {
    has_password: !!data.has_password,
    providers: data.providers ?? [],
    identities: data.identities ?? [],
  }
}

export async function unbindMySsoIdentity(providerId: string, password?: string): Promise<void> {
  await apiFetch(`/api/v1/me/sso-identities/${encodeURIComponent(providerId)}/unbind`, {
    method: 'POST',
    body: JSON.stringify(password ? { password } : {}),
  })
}

export async function adminUnbindUserSsoIdentity(userId: number, providerId: string): Promise<void> {
  await apiFetch(`/api/v1/admin/users/${userId}/sso-identities/${encodeURIComponent(providerId)}`, {
    method: 'DELETE',
  })
}

// --- 2.1.0 兼容封装 ---

export interface SsoConfig {
  enabled: boolean
  issuer: string
  client_id: string
  scopes: string[]
  auto_link_username: boolean
  auto_create_users: boolean
  has_secret: boolean
  redirect_uri: string
}

export async function unbindMySso(password: string): Promise<void> {
  await apiFetch('/api/v1/me/oidc/unbind', { method: 'POST', body: JSON.stringify({ password }) })
}

export async function adminUnbindSso(userId: number): Promise<void> {
  await apiFetch(`/api/v1/admin/users/${userId}/unbind-oidc`, { method: 'POST' })
}

/** 回调 302 携带 ?sso_error=<code> 后展示的中文提示。 */
export const SSO_ERROR_MESSAGES: Record<string, string> = {
  oidc_disabled: '该 SSO 登录入口当前未启用，请使用其他方式登录。',
  oidc_not_configured: 'SSO 配置无效或身份提供方暂时不可达，请联系管理员。',
  oidc_state_mismatch: '登录会话已过期或请求异常，请重新发起 SSO 登录。',
  oidc_provider_denied: '身份提供方拒绝了本次授权，请重试或联系管理员。',
  oidc_exchange_failed: 'SSO 登录凭据交换失败，请重试；若持续失败请联系管理员。',
  oidc_identity_unbound: '当前 IdP 账号尚未开通本站访问，请联系管理员绑定或开通。',
  oidc_identity_taken: '该 SSO 身份已绑定其他账号，请勿重复绑定。',
  oidc_username_invalid: '身份提供方返回的标识符不符合本站用户名规则，无法自动创建账号。',
  oidc_username_missing: '身份提供方返回的令牌缺少配置的标识符字段，请联系管理员检查字段映射或 IdP 配置。',
  oidc_username_conflict: '同名用户已存在，无法自动创建账号，请联系管理员绑定。',
  oidc_account_disabled: '该账号已被禁用，请联系管理员。',
  oidc_bind_requires_login: '绑定 SSO 身份前请先登录本站。',
  oidc_rate_limited: '尝试过于频繁，请稍后再试。',
  oidc_internal: 'SSO 登录过程中出现内部错误，请稍后重试。',
  sso_identifier_denied: '当前外部账号不在该 SSO 提供商允许的标识符规则范围内。',
  sso_provider_already_bound: '当前账号已绑定该提供商的另一个外部身份，请先解除绑定后再更换。',
}
