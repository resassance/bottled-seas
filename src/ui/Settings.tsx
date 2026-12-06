import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Activity, AudioLines, Download, Monitor, Sparkles, Waves } from 'lucide-react';
import { useProfile } from '../profile.ts';
import { androidApp } from '../platform.ts';
import type { Quality } from '../profile-data.ts';

const QUALITY_LABELS: { value: Quality; name: string }[] = [
  { value: 'auto', name: 'Авто' }, { value: 'low', name: 'Низкое' },
  { value: 'medium', name: 'Среднее' }, { value: 'high', name: 'Высокое' },
];

function SettingRow({ icon, title, detail, children }: {icon: ReactNode; title: string; detail: string; children: ReactNode}) {
  return <div className="setting-row">
    <span className="setting-icon">{icon}</span>
    <div className="setting-description"><strong>{title}</strong><span>{detail}</span></div>
    {children}
  </div>;
}

export function Settings() {
  const settings = useProfile((store) => store.profile.settings);
  const setSettings = useProfile((store) => store.setSettings);
  const [offlineReady, setOfflineReady] = useState(() => androidApp || Boolean(navigator.serviceWorker?.controller));
  useEffect(() => {
    if (androidApp) return;
    const workers = navigator.serviceWorker;
    if (!workers) return;
    const refresh = () => setOfflineReady(Boolean(workers.controller));
    workers.addEventListener('controllerchange', refresh);
    refresh();
    return () => workers.removeEventListener('controllerchange', refresh);
  }, []);

  return <>
    <header className="page-heading"><div><h1>Настройки</h1><p>Изменения сразу применяются и сохраняются в этом браузере.</p></div></header>
    <section className="settings-panel panel" aria-labelledby="visual-title">
      <h2 id="visual-title">Графика и звук</h2>
      <SettingRow icon={<Monitor size={20} />} title="Качество графики" detail="Разрешение сцены, частота кадров, вода и число частиц.">
        <select value={settings.quality} aria-label="Качество графики"
          onChange={(event) => setSettings({ quality: event.target.value as Quality })}>
          {QUALITY_LABELS.map(({ value, name }) => <option key={value} value={value}>{name}</option>)}
        </select>
      </SettingRow>
      <SettingRow icon={<Sparkles size={20} />} title="Эффекты боя" detail="Полёт снарядов, всплески, вспышки и обломки.">
        <input className="switch" type="checkbox" role="switch" aria-label="Эффекты боя" checked={settings.effects}
          onChange={(event) => setSettings({ effects: event.target.checked })} />
      </SettingRow>
      <SettingRow icon={<Waves size={20} />} title="Анимации окружения" detail="Рябь воды и покачивание кораблей.">
        <input className="switch" type="checkbox" role="switch" aria-label="Анимации окружения" checked={settings.motion}
          onChange={(event) => setSettings({ motion: event.target.checked })} />
      </SettingRow>
      <SettingRow icon={<AudioLines size={20} />} title="Звук игры" detail="Прибой в мастерской, выстрелы и открытие бутылок.">
        <input className="switch" type="checkbox" role="switch" aria-label="Звук игры" checked={settings.sound}
          onChange={(event) => setSettings({ sound: event.target.checked })} />
      </SettingRow>
      <SettingRow icon={<Activity size={20} />} title="Показатели 3D" detail="FPS, вызовы рендера и число треугольников на экране.">
        <input className="switch" type="checkbox" role="switch" aria-label="Показатели 3D" checked={settings.stats}
          onChange={(event) => setSettings({ stats: event.target.checked })} />
      </SettingRow>
    </section>
    <section className="settings-panel panel" aria-labelledby="offline-title">
      <h2 id="offline-title">Офлайн-игра</h2>
      <SettingRow icon={<Download size={20} aria-hidden="true" />} title="Копия на этом устройстве"
        detail={androidApp ? 'Одиночные режимы и коллекция встроены в приложение.'
          : offlineReady ? 'Одиночные режимы, коллекция и бутылки доступны без сети.'
            : 'Копия сохраняется при первом открытии собранной игры по HTTPS или на localhost.'}>
        <span role="status" className="offline-state">{offlineReady ? 'Готова' : 'Недоступна'}</span>
      </SettingRow>
    </section>
  </>;
}
