import { Alert, List } from '@mantine/core';
import { IconAlertCircle } from '@tabler/icons-react';

/** Form / API hatalarını tek kutuda gösterir. Birden fazla hata madde madde listelenir. */
export function FormErrors({ errors, title }: { errors?: string[] | string | null; title?: string }) {
  const list = (Array.isArray(errors) ? errors : (errors ?? '').split('\n')).map((x) => x.trim()).filter(Boolean);
  if (!list.length) return null;
  return (
    <Alert color="red" variant="light" role="alert" icon={<IconAlertCircle size={16} />} title={title ?? (list.length > 1 ? 'Lütfen aşağıdakileri düzeltin' : undefined)} py={8}>
      {list.length === 1 ? list[0] : <List size="sm" spacing={2}>{list.map((x) => <List.Item key={x}>{x}</List.Item>)}</List>}
    </Alert>
  );
}
