import { useState } from 'react';
import { Container, Stack, Paper, Text } from '@mantine/core';
import { useSearchParams } from 'react-router';
import { FinanceHeader } from '~/components/finance/FinanceHeader';
import { MemberSelect } from '~/components/finance/MemberSelect';
import { MemberFinancePanel } from '~/components/finance/MemberFinancePanel';

/** Üyenin Finans sekmesi, ayrı sayfa olarak (/member-finance?memberId=...). Finans detaylarındaki "Üye Kartını Aç" buraya gelir. */
export default function MemberFinancePage() {
  const [params, setParams] = useSearchParams();
  const [memberId, setMemberId] = useState<number | null>(Number(params.get('memberId')) || null);
  return (
    <Container size="xl" py="sm">
      <Stack gap="md">
        <FinanceHeader title="Üye Finansı" subtitle="Üyenin aidat, bağış, borç/alacak ve ekstresi" />
        <Paper withBorder p="sm" radius="md" maw={480}>
          <MemberSelect label="Üye" value={memberId} onChange={(id) => { setMemberId(id); setParams(id ? { memberId: String(id) } : {}); }} />
        </Paper>
        {memberId ? <MemberFinancePanel key={memberId} memberId={memberId} /> : <Text c="dimmed">Bir üye seçin.</Text>}
      </Stack>
    </Container>
  );
}
