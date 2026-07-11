import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
const GRADE_COLORS = {
    A: 'text-green-600 bg-green-100',
    B: 'text-blue-600 bg-blue-100',
    C: 'text-yellow-600 bg-yellow-100',
    D: 'text-orange-600 bg-orange-100',
    F: 'text-red-600 bg-red-100',
};
export function OverallGauge({ score, grade }) {
    const gradeStyle = GRADE_COLORS[grade] ?? 'text-gray-600 bg-gray-100';
    return (_jsxs("div", { className: "flex flex-col items-center gap-2", children: [_jsx("div", { className: `w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold ${gradeStyle}`, children: grade }), _jsx("div", { className: "text-3xl font-bold text-gray-900", children: score.toFixed(0) }), _jsx("div", { className: "text-xs text-gray-500", children: "Overall score" })] }));
}
