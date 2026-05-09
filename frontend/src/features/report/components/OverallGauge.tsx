const GRADE_COLORS: Record<string, string> = {
  A: 'text-green-600 bg-green-100',
  B: 'text-blue-600 bg-blue-100',
  C: 'text-yellow-600 bg-yellow-100',
  D: 'text-orange-600 bg-orange-100',
  F: 'text-red-600 bg-red-100',
};

export function OverallGauge({ score, grade }: { score: number; grade: string }) {
  const gradeStyle = GRADE_COLORS[grade] ?? 'text-gray-600 bg-gray-100';

  return (
    <div className="flex flex-col items-center gap-2">
      <div className={`w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold ${gradeStyle}`}>
        {grade}
      </div>
      <div className="text-3xl font-bold text-gray-900">{score.toFixed(0)}</div>
      <div className="text-xs text-gray-500">Overall score</div>
    </div>
  );
}
