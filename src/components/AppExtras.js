// App-wide: Android deep links and the screen time counter.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { App as NativeApp } from '@capacitor/app';
import { isAndroidApp } from '../lib/updateChecker';
import { deepLinkPath, addUsage, getDailyLimit, dayKey } from '../lib/tools';

export default function AppExtras() {
  const navigate = useNavigate();
  const [reminder, setReminder] = useState(false);

  useEffect(() => {
    if (!isAndroidApp()) return undefined;
    const handle = NativeApp.addListener('appUrlOpen', ({ url }) => {
      const path = deepLinkPath(url);
      if (path) navigate(path);
    });
    return () => { Promise.resolve(handle).then((h) => h?.remove()); };
  }, [navigate]);

  useEffect(() => {
    let shownFor = '';
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const used = addUsage(15);
      const limit = getDailyLimit();
      if (limit && used >= limit * 60 && shownFor !== dayKey()) { shownFor = dayKey(); setReminder(true); }
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  if (!reminder) return null;
  return (
    <div role="alert" className="fixed left-3 right-3 bottom-24 z-[190] mx-auto max-w-[520px] bg-[#11152E] text-white rounded-2xl p-4 flex items-center gap-3 shadow-xl">
      <p className="flex-1 text-[13px] font-semibold">You’ve reached your daily time on B-Link. Time for a break?</p>
      <button className="bg-white text-[#11152E] font-bold text-[13px] rounded-xl px-4 min-h-[40px]" onClick={() => setReminder(false)}>OK</button>
    </div>
  );
}
