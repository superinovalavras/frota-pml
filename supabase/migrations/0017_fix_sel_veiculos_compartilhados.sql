-- 0017_fix_sel_veiculos_compartilhados.sql
-- Correção: a 0016 (portaria) recriou "sel_veiculos" a partir da versão da 0003
-- e perdeu a cláusula de compartilhamento da 0013. Quem só enxerga carros
-- compartilhados com a sua secretaria (secretarias_visiveis) passou a não ver
-- nenhum veículo — o seletor do agendamento fica vazio.
--
-- Recria a política com as três regras: master/portaria, dona e compartilhada.

drop policy if exists "sel_veiculos" on public.veiculos;
create policy "sel_veiculos" on public.veiculos
  for select to authenticated using (
    public.eh_master()
    or public.eh_portaria()
    or (
      secretaria_id = public.minha_secretaria()
      and (
        public.meu_perfil() = 'gestor'
        or superintendencia_id is null
        or superintendencia_id = public.minha_superintendencia()
      )
    )
    or (public.minha_secretaria() = any(secretarias_visiveis))
  );
