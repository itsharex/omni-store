import { useState } from 'react'
import { Avatar, type AvatarProps } from '@fluentui/react-components'

interface UserAvatarProps {
  displayName: string
  avatarUrl?: string
  size?: AvatarProps['size']
  shape?: AvatarProps['shape']
  className?: string
}

// 统一头像渲染：优先展示已验证的外部 SSO 头像；地址为空或加载失败时静默回退到首字母头像。
export function UserAvatar({
  displayName,
  avatarUrl,
  size = 32,
  shape = 'circular',
  className,
}: UserAvatarProps) {
  const [failedUrl, setFailedUrl] = useState('')
  const src = avatarUrl && avatarUrl !== failedUrl ? avatarUrl : undefined
  const initial = (displayName || 'U').trim().slice(0, 1).toUpperCase() || 'U'

  return (
    <Avatar
      name={displayName}
      initials={initial}
      size={size}
      shape={shape}
      color="brand"
      className={className}
      image={
        src
          ? {
              src,
              referrerPolicy: 'no-referrer',
              onError: () => setFailedUrl(src),
            }
          : undefined
      }
    />
  )
}
