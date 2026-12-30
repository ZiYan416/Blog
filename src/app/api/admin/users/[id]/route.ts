import { profileUpdate } from '@/features/studio/account'
import { createClient as createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { apiError, getErrorMessage } from '@/lib/api-response'
import { NextResponse } from 'next/server'
import { AccessError, requireAdmin } from '@/lib/server-auth'

export async function DELETE(
  request: Request,
  props: { params: Promise<{ id: string }> }
) {
  const params = await props.params
  try {
    const { id } = await params
    const supabase = await createServerClient()

    const user = await requireAdmin(supabase)

    // 防止删除自己
    if (id === user.id) {
      return apiError('无法删除自己的账户', 400, 'SELF_DELETE_NOT_ALLOWED')
    }

    const { data: targetProfile } = await supabase
      .from('profiles')
      .select('id, email')
      .eq('id', id)
      .maybeSingle()

    if (!targetProfile) {
      return apiError('用户不存在', 404, 'USER_NOT_FOUND')
    }

    const adminSupabase = createAdminClient()
    const { error: authDeleteError } = await adminSupabase.auth.admin.deleteUser(id)

    if (authDeleteError) {
      return apiError(authDeleteError.message, 500, 'AUTH_USER_DELETE_FAILED')
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof AccessError) {
      return apiError(error.message, error.status, error.code)
    }
    console.error('删除用户失败:', error)
    return apiError(getErrorMessage(error), 500, 'USER_DELETE_FAILED')
  }
}

// Role changes use the dedicated set_user_admin RPC and never ride on a profile edit.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const supabase = await createServerClient()
    await requireAdmin(supabase)
    const { id } = await params
    const parsed = profileUpdate.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return apiError(parsed.error.issues[0].message, 400, 'INVALID_PROFILE')
    const { updated_at, ...fields } = parsed.data
    const query = supabase.from('profiles').update(fields).eq('id', id)
    const versioned = updated_at ? query.eq('updated_at', updated_at) : query.is('updated_at', null)
    const { data, error } = await versioned.select('updated_at').maybeSingle()
    if (error) throw error
    if (!data) return apiError('资料已被修改或删除，请刷新后重试。', 409, 'STALE_PROFILE')
    return NextResponse.json({ ...fields, updated_at: data.updated_at })
  } catch (error) {
    if (error instanceof AccessError) return apiError(error.message, error.status, error.code)
    console.error('更新用户资料失败', error)
    return apiError('资料未能保存，请重试。', 500, 'USER_UPDATE_FAILED')
  }
}
