import { useEffect, useMemo, useRef, useState } from 'react';
import { Select, Text, Group, Badge, Loader } from '@mantine/core';
import { useFinanceManagementService, type MemberOption } from '~/services/financeManagementService';

/** Aynı adlı üyeler karışmasın diye her seçenekte üye no ve il görünür. */
export const memberLabel = (m: MemberOption) =>
  `${m.fullName} · Üye No ${m.id}${m.provinceName ? ' · ' + m.provinceName : ''}${m.isActive ? '' : ' (pasif)'}`;

/**
 * Üye Yönetimi kayıtlarından üye seçimi (ad soyad, üye no veya telefonla arama).
 * Kayıt kalıcı üye kimliğine (id) bağlanır; üyenin adı sonradan değişse de geçmiş korunur.
 */
export function MemberSelect({ value, onChange, label = 'Üye', description, disabled, required, placeholder }: {
  value: number | null | undefined; onChange: (id: number | null, member?: MemberOption) => void;
  label?: React.ReactNode; description?: React.ReactNode; disabled?: boolean; required?: boolean; placeholder?: string;
}) {
  const service = useFinanceManagementService();
  const [options, setOptions] = useState<MemberOption[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = useMemo(() => options.find((o) => o.id === value), [options, value]);

  // Seçili üye listede yoksa (ör. üye kartından açıldı) kimlikle yükle
  useEffect(() => {
    if (!value || options.some((o) => o.id === value)) return;
    service.searchMembers(undefined, value).then((r) => setOptions((prev) => [...(r ?? []), ...prev.filter((p) => p.id !== value)])).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const runSearch = (q: string) => {
    setSearch(q);
    if (timer.current) clearTimeout(timer.current);
    if (selected && q === memberLabel(selected)) return;
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const r = await service.searchMembers(q.trim() || undefined);
        setOptions((prev) => {
          const keep = prev.filter((p) => p.id === value);
          return [...keep, ...(r ?? []).filter((x) => x.id !== value)];
        });
      } catch { /* arama hatası sessiz geçer */ } finally { setLoading(false); }
    }, 300);
  };

  return (
    <Select label={label} description={description} disabled={disabled} required={required} searchable clearable
      placeholder={placeholder ?? 'Ad soyad, üye no arayın'}
      data={options.map((o) => ({ value: String(o.id), label: memberLabel(o) }))}
      value={value ? String(value) : null}
      searchValue={search} onSearchChange={runSearch}
      onDropdownOpen={() => { if (!options.length) runSearch(''); }}
      filter={({ options: o }) => o}
      rightSection={loading ? <Loader size={14} /> : undefined}
      nothingFoundMessage={loading ? 'Aranıyor…' : 'Üye bulunamadı'}
      onChange={(v) => { const id = v ? Number(v) : null; onChange(id, options.find((o) => o.id === id)); }}
      renderOption={({ option }) => {
        const m = options.find((o) => String(o.id) === option.value);
        if (!m) return option.label;
        return (
          <Group gap={6} wrap="nowrap">
            <Text size="sm">{m.fullName}</Text>
            <Badge size="xs" variant="light">No {m.id}</Badge>
            {m.provinceName && <Text size="xs" c="dimmed">{m.provinceName}</Text>}
            {!m.isActive && <Badge size="xs" color="gray">pasif</Badge>}
          </Group>
        );
      }} />
  );
}
