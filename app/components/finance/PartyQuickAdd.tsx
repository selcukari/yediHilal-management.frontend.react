import { useEffect, useState } from 'react';
import { Modal, TextInput, Select, MultiSelect, Button, Group, Stack } from '@mantine/core';
import { useFinanceManagementService, apiErrorMessage, type FinanceParty } from '~/services/financeManagementService';
import { partyRoleOptions } from '~/utils/financeFormat';
import { toast } from '~/utils/toastMessages';

/** Cari kart ekleme/düzenleme penceresi. Formlardan hızlı ekleme için de kullanılır. */
export function PartyFormModal({ opened, onClose, onSaved, party, defaultRoles = [] }: {
  opened: boolean; onClose: () => void; onSaved: (p: FinanceParty) => void; party?: FinanceParty | null; defaultRoles?: string[];
}) {
  const service = useFinanceManagementService();
  const [form, setForm] = useState(() => initial(party, defaultRoles));
  const [saving, setSaving] = useState(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (opened) setForm(initial(party, defaultRoles)); }, [opened, party?.id]);

  const save = async () => {
    setSaving(true);
    try {
      const saved = await service.saveParty({ ...form, roles: form.roles.join(','), memberId: form.memberId ? Number(form.memberId) : null } as any, party?.id);
      toast.success('Cari kart kaydedildi.');
      onSaved(saved);
      onClose();
    } catch (e) { toast.error(apiErrorMessage(e)); } finally { setSaving(false); }
  };

  return (
    <Modal opened={opened} onClose={onClose} title={party ? 'Cari kartı düzenle' : 'Yeni cari kart'} centered>
      <Stack gap="sm">
        <TextInput label="Ad / Unvan" required value={form.name} onChange={(e) => setForm({ ...form, name: e.currentTarget.value })} />
        <Group grow>
          <Select label="Tür" data={[{ value: 'person', label: 'Kişi' }, { value: 'company', label: 'Kurum / Firma' }]} value={form.partyType}
            onChange={(v) => setForm({ ...form, partyType: (v as any) ?? 'person' })} allowDeselect={false} />
          <MultiSelect label="Roller" data={partyRoleOptions} value={form.roles} onChange={(v) => setForm({ ...form, roles: v })} />
        </Group>
        <Group grow>
          <TextInput label="Telefon" value={form.phone ?? ''} onChange={(e) => setForm({ ...form, phone: e.currentTarget.value })} />
          <TextInput label="E-posta" value={form.email ?? ''} onChange={(e) => setForm({ ...form, email: e.currentTarget.value })} />
        </Group>
        <Group grow>
          <TextInput label="Vergi / TC no" value={form.taxNumber ?? ''} onChange={(e) => setForm({ ...form, taxNumber: e.currentTarget.value })} />
          <TextInput label="Üye no (varsa)" value={form.memberId ?? ''} onChange={(e) => setForm({ ...form, memberId: e.currentTarget.value.replace(/\D/g, '') })} />
        </Group>
        <TextInput label="Not" value={form.note ?? ''} onChange={(e) => setForm({ ...form, note: e.currentTarget.value })} />
        {party && <Select label="Durum" data={[{ value: '1', label: 'Aktif' }, { value: '0', label: 'Pasif' }]} value={form.isActive ? '1' : '0'}
          onChange={(v) => setForm({ ...form, isActive: v === '1' })} allowDeselect={false} />}
        <Group justify="flex-end"><Button variant="default" onClick={onClose}>Vazgeç</Button><Button loading={saving} onClick={save}>Kaydet</Button></Group>
      </Stack>
    </Modal>
  );
}

function initial(p: FinanceParty | null | undefined, defaultRoles: string[]) {
  return {
    name: p?.name ?? '', partyType: p?.partyType ?? 'person', roles: p?.roles ? p.roles.split(',') : defaultRoles,
    phone: p?.phone ?? '', email: p?.email ?? '', taxNumber: p?.taxNumber ?? '', note: p?.note ?? '',
    memberId: p?.memberId ? String(p.memberId) : '', isActive: p?.isActive ?? true,
  };
}
