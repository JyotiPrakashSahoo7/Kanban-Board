
REVOKE EXECUTE ON FUNCTION public.is_board_member(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_board_admin(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.shares_board_with(UUID, UUID) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.invite_member_by_email(UUID, TEXT) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_board() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_board_member(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_board_admin(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.shares_board_with(UUID, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.invite_member_by_email(UUID, TEXT) TO authenticated;
