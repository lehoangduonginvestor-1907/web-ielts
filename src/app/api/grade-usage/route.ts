import { currentRole } from '@/lib/session';
import { gradeBudgetUsd, readGradeUsage } from '@/lib/gradeBudget';

// Số tiền chấm bài bằng key trả phí trong tháng, hiện ở Journal → Settings
export async function GET() {
  if (!(await currentRole())) return new Response('Unauthorized', { status: 401 });
  const paid = !!process.env.GEMINI_GRADE_KEY?.trim();
  try {
    return Response.json({ paid, budgetUsd: gradeBudgetUsd(), ...(await readGradeUsage()) });
  } catch {
    return Response.json({ error: 'The spending record could not be read, so paid grading is off.' }, { status: 500 });
  }
}
