import WritingMockRoom from '@/components/writing/WritingMockRoom';

export default async function WritingMockPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  return <WritingMockRoom mockId={id} />;
}
