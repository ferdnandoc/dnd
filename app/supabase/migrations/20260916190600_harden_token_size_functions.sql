-- Same hardening as 20260916144153_harden_security_definer_functions.sql,
-- for the two functions added by 20260916190500_tokens_dnd_size_rules.sql
-- (the database linter flags a mutable search_path as a hijacking risk).
alter function public.token_cells_for_size(text) set search_path = public;
alter function public.tokens_set_size_from_creature_size() set search_path = public;
