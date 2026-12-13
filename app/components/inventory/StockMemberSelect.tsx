import { useEffect, useRef, useState } from 'react';
import { Select, Group, Text, Badge, Loader } from '@mantine/core';
import { useStockService, type StockMemberOption } from '~/services/stockManagementService';

/**
 * Teslim alan / iade eden üye: Üye Yönetimi'ndeki kayıtlardan tek üye seçimi (ad, telefon veya üye no ile arama).
 * Backend: GET api/StockManagement/member-search (stok yetkilerinden biri gerekir).
 */
export function StockMemberSelect({ value, onChange, label = 'Üye', required, description, error, placeholder }: {
  value: number | null; onChange: (id: number | null, m?: StockMemberOption) => void; label?: string; required?: boolean;
  description?: React.ReactNode; error?: React.ReactNode; placeholder?: string;
}) {
  const service = useStockService();
  const [items, setItems] = useState<StockMemberOption[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!value || items.some((i) => i.id === value)) return;
    service.getMemberOption(value).then((m) => { if (m) setItems((p) => [m, ...p.filter((x) => x.id !== m.id)]); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const run = (q: string) => {
    setSearch(q);
    const sel = items.find((i) => i.id === value);
    if (sel && q === sel.fullName) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const t = q.trim();
      if (t.length < 2 && !/^\d+$/.test(t)) return;
      setLoading(true);
      try {
        const r = await service.searchMembers(t);
        setItems((p) => [...p.filter((x) => x.id === value), ...r.filter((x) => x.id !== value)]);
      } catch { /* sessiz */ } finally { setLoading(false); }
    }, 300);
  };
  const sel = items.find((i) => i.id === value);
  return (
    <Select label={label} required={required} searchable clearable placeholder={placeholder ?? 'Ad soyad, telefon veya üye no yazın'} error={error}
      description={description ?? (sel ? `Üye No ${sel.id}${sel.provinceName ? ' · ' + sel.provinceName : ''}` : undefined)}
      data={items.map((m) => ({ value: String(m.id), label: m.fullName }))} value={value ? String(value) : null}
      searchValue={search} onSearchChange={run} filter={({ options }) => options}
      rightSection={loading ? <Loader size={14} /> : undefined} nothingFoundMessage={loading ? 'Aranıyor…' : 'En az 2 harf yazın'}
      onChange={(v) => { const id = v ? Number(v) : null; onChange(id, items.find((m) => m.id === id)); }}
      renderOption={({ option }) => {
        const m = items.find((x) => String(x.id) === option.value);
        if (!m) return option.label;
        return (
          <Group gap={6} wrap="nowrap">
            <Text size="sm">{m.fullName}</Text>
            <Badge size="xs" variant="light">No {m.id}</Badge>
            {m.provinceName && <Text size="xs" c="dimmed">{m.provinceName}</Text>}
          </Group>
        );
      }} />
  );
}
