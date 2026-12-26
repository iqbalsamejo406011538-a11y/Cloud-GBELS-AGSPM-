import React from 'react';
import { FormattedMonthHoliday } from '../lib/holidays';
import { CalendarCheck2, Bell } from 'lucide-react';

interface PublicHolidaysRegisterListProps {
  monthHolidays: FormattedMonthHoliday[];
  selectedMonth: number;
  selectedYear: number;
  variant?: 'student' | 'teacher';
}

export const PublicHolidaysRegisterList: React.FC<PublicHolidaysRegisterListProps> = ({
  monthHolidays,
  selectedMonth,
  selectedYear,
  variant = 'student'
}) => {
  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const monthName = monthNames[selectedMonth - 1] || `Month ${selectedMonth}`;

  return (
    <div className="mt-3 border border-slate-400 rounded-lg overflow-hidden bg-white text-slate-900 shadow-2xs break-inside-avoid print:mt-2">
      {/* Header Banner */}
      <div className="bg-slate-900 text-white px-3 py-1.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarCheck2 size={13} className="text-amber-400 shrink-0" />
          <span className="font-serif font-black text-[10px] print:text-[9px] uppercase tracking-wider text-amber-300">
            PUBLIC & GAZETTED HOLIDAYS SCHEDULE (EXCLUDING SUNDAYS)
          </span>
          <span className="text-[9.5px] print:text-[8.5px] text-slate-200 font-serif font-bold">
            — سرڪاري ۽ عام موڪلن جو گوشوارو (آچر کانسواءِ)
          </span>
        </div>
        <div className="text-right text-[9px] print:text-[8px] text-slate-300 font-mono">
          <span>{monthName} {selectedYear}</span>
          <span className="ml-1.5 px-1.5 py-0.2 bg-slate-800 border border-slate-700 rounded text-amber-300 font-bold">
            {monthHolidays.length} {monthHolidays.length === 1 ? 'HOLIDAY' : 'HOLIDAYS'}
          </span>
        </div>
      </div>

      {/* Content Table or Empty State */}
      {monthHolidays.length > 0 ? (
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-left text-[9px] print:text-[8px] border-collapse font-sans">
            <thead>
              <tr className="bg-slate-100 text-slate-900 font-bold uppercase border-b border-slate-300 text-[8.5px] print:text-[7.5px]">
                <th className="py-1 px-2 w-8 text-center border-r border-slate-300">S.#</th>
                <th className="py-1 px-2.5 w-24 border-r border-slate-300">Date / تاريخ</th>
                <th className="py-1 px-2.5 w-24 border-r border-slate-300">Day / ڏينھن</th>
                <th className="py-1 px-3 border-r border-slate-300">Holiday Name & Details / موڪل جو تفصيل ۽ عنوان</th>
                <th className="py-1 px-3 w-44 text-center">Category & Authority / حيثيت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {monthHolidays.map((hol, idx) => (
                <tr key={hol.dateKey} className="hover:bg-slate-50">
                  <td className="py-1 px-2 text-center font-mono font-bold text-slate-800 border-r border-slate-300">
                    {idx + 1}
                  </td>
                  <td className="py-1 px-2.5 font-mono font-bold text-rose-700 border-r border-slate-300">
                    {String(hol.dayNum).padStart(2, '0')}-{String(selectedMonth).padStart(2, '0')}-{selectedYear}
                  </td>
                  <td className="py-1 px-2.5 font-semibold text-slate-800 border-r border-slate-300">
                    <span>{hol.dayName}</span>{' '}
                    <span className="text-slate-500 font-serif font-bold">({hol.sindhiDayName})</span>
                  </td>
                  <td className="py-1 px-3 text-slate-900 border-r border-slate-300">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-bold text-slate-950">{hol.title}</span>
                      {hol.sindhiTitle && (
                        <span className="text-slate-600 font-serif font-bold text-[9.5px] print:text-[8.5px]">
                          — {hol.sindhiTitle}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-1 px-3 text-center">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[8px] print:text-[7.5px] font-bold bg-rose-50 border border-rose-200 text-rose-800">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-600"></span>
                      <span>{hol.category || 'Gazetted Public Holiday (عام موڪل)'}</span>
                      {hol.notificationRef && (
                        <span className="text-slate-600 font-mono text-[7px]">[{hol.notificationRef}]</span>
                      )}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-2 text-center text-[9.5px] print:text-[8.5px] text-slate-600 font-medium bg-slate-50 flex items-center justify-center gap-2">
          <Bell size={12} className="text-slate-400" />
          <span>
            <strong>Official Public Holidays (Excluding Sundays):</strong> None observed in {monthName} {selectedYear} • هن مهيني ۾ آچر کانسواءِ ٻي ڪا به سرڪاري عام موڪل نه آهي.
          </span>
        </div>
      )}
    </div>
  );
};
