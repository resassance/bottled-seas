import { useEffect, useRef, useState } from 'react';
import {
  Anchor, ArrowRight, ChevronLeft, CircleHelp, Compass, LibraryBig, Map,
  Settings2, ShipWheel, Swords, Telescope, Users,
} from 'lucide-react';
import { findMission, missionAvailable } from '../game/campaign.ts';
import { assignmentsView } from '../game/assignments.ts';
import { CHALLENGES, findChallenge } from '../game/challenges.ts';
import type { Match } from '../game/classic.ts';
import { COLLECTION_EVENTS, TURN_RULE_TEXT, findCollectionEvent } from '../game/collection-events.ts';
import { findExpedition } from '../game/expeditions.ts';
import { RIVALS, findRival } from '../game/rivals.ts';
import type { Expedition, ExpeditionId, ExpeditionLeg } from '../game/expeditions.ts';
import { SHIP_CATALOG } from '../render/catalog.ts';
import type { ShipModel } from '../render/catalog.ts';
import { playBottleReveal, primeAudio, startCoastAmbience } from '../render/sound.ts';
import { useProfile } from '../profile.ts';
import { androidApp } from '../platform.ts';
import { roomCode, validRoomCode } from '../online/protocol.ts';
import { Battle } from './Battle.tsx';
import { Assignments } from './Assignments.tsx';
import { BottleWorkshop } from './BottleWorkshop.tsx';
import { Campaign } from './Campaign.tsx';
import { CaptainLog } from './CaptainLog.tsx';
import { Challenges } from './Challenges.tsx';
import { Collection } from './Collection.tsx';
import { CollectionEvents } from './CollectionEvents.tsx';
import { CrewScreen } from './CrewScreen.tsx';
import { ExpeditionMap } from './ExpeditionMap.tsx';
import { ExhibitView } from './ExhibitView.tsx';
import { FleetSetup } from './FleetSetup.tsx';
import { FriendsRoom } from './FriendsRoom.tsx';
import { Settings } from './Settings.tsx';
import { ShowcaseScreen } from './ShowcaseScreen.tsx';
import { Rivals } from './Rivals.tsx';

const NAV = [
  { id: 'workshop', label: 'Мастерская', icon: Compass },
  { id: 'campaign', label: 'Кампания', icon: Map },
  { id: 'battle', label: 'Морской бой', icon: Swords },
  { id: 'collection', label: 'Коллекция', icon: LibraryBig },
  { id: 'settings', label: 'Настройки', icon: Settings2 },
] as const;

function currentRoute() {
  const [hash, section, id, extra] = location.hash.slice(1).split('/');
  if (androidApp && ['friends', 'online', 'captain', 'crew'].includes(hash)) return { page: 'workshop' as const };
  if (hash === 'crew' && section === 'showcase' && !id) return { page: 'showcase' as const };
  if (hash === 'crew' && section === 'profile' && id && !extra && /^[A-F0-9]{12}$/i.test(id)) {
    return { page: 'crew-profile' as const, captainCode: id.toUpperCase() };
  }
  if (hash === 'online' || hash === 'captain' || hash === 'crew') return { page: hash };
  if (hash === 'friends') {
    const code = roomCode(section ?? '');
    return { page: 'friends' as const, inviteCode: !id && validRoomCode(code) ? code : undefined };
  }
  if (hash === 'campaign') {
    const mission = !extra && id && (section === 'battle' || section === 'reward') ? findMission(id) : undefined;
    return {
      page: 'campaign' as const,
      mission: section === 'battle' ? mission : undefined,
      reward: section === 'reward' ? mission?.id : undefined,
    };
  }
  if (hash === 'expeditions') {
    const expedition = section && !extra ? findExpedition(section) : undefined;
    return { page: 'expeditions' as const, expedition, leg: expedition?.legs.find((leg) => leg.id === id) };
  }
  if (hash === 'challenges') {
    return { page: 'challenges' as const, challenge: section && !id ? findChallenge(section) : undefined };
  }
  if (hash === 'assignments') return { page: 'assignments' as const };
  if (hash === 'rivals') {
    return {
      page: 'rivals' as const,
      rival: section && !id ? findRival(section) : undefined,
      featuredRival: section === 'featured' && id && !extra ? findRival(id) : undefined,
    };
  }
  if (hash === 'events') {
    return {
      page: 'events' as const,
      event: section && !id ? findCollectionEvent(section) : undefined,
      featuredEvent: section === 'featured' && id && !extra ? findCollectionEvent(id) : undefined,
    };
  }
  const page = hash === 'expanded' || hash === 'shipyard' || hash === 'bottles' ? hash
    : NAV.find((page) => page.id === hash)?.id ?? 'workshop';
  return { page };
}

function Workshop({ inspect, openRules }: { inspect: (id: ShipModel) => void; openRules: () => void }) {
  const profile = useProfile((store) => store.profile);
  const featured = SHIP_CATALOG.find((ship) => ship.id === profile.featured) ?? SHIP_CATALOG[0];
  const sound = profile.settings.sound;
  useEffect(() => sound ? startCoastAmbience() : undefined, [sound]);

  return <section className="workshop" aria-labelledby="game-title">
    <ExhibitView model={featured.id} bottled workshop />
    <div className="workshop-shade" aria-hidden="true" />
    <div className="workshop-tools">
      <button type="button" className="icon-button" onClick={openRules} aria-label="Правила боя"><CircleHelp size={20} /></button>
      <a className="icon-button" href="#settings" aria-label="Настройки"><Settings2 size={19} /></a>
    </div>
    <div className="wordmark">
      <h1 id="game-title"><span>Bottled</span>{' '}<span>Seas</span></h1>
      <div className="wordmark-rule" aria-hidden="true"><Anchor size={18} strokeWidth={1.5} /></div>
    </div>
    <nav className="workshop-actions" aria-label="Главное меню">
      <button type="button" className="workshop-examine" aria-label={`Осмотреть «${featured.name}»`}
        onClick={() => inspect(featured.id)}>
        <Telescope size={17} aria-hidden="true" />{featured.name}
      </button>
      <a href="#battle" className="button primary sail-button">
        <Swords size={21} aria-hidden="true" /> Выйти в море <ArrowRight className="sail-arrow" size={18} aria-hidden="true" />
      </a>
      <div className="workshop-secondary" data-local={androidApp || undefined}>
        <a href="#campaign" className="button workshop-link"><Map size={18} aria-hidden="true" /> Кампания</a>
        {!androidApp && <a href="#friends" className="button workshop-link"><Users size={18} aria-hidden="true" /> С другом</a>}
        <a href="#collection" className="button workshop-link"><LibraryBig size={18} aria-hidden="true" /> Коллекция</a>
      </div>
    </nav>
  </section>;
}

export function App() {
  const [route, setRoute] = useState(currentRoute);
  const [selected, setSelected] = useState<ShipModel>();
  const [rules, setRules] = useState(false);
  const mainContent = useRef<HTMLElement>(null);
  const storageAvailable = useProfile((store) => store.storageAvailable);
  const progress = useProfile((store) => store.profile.campaign);
  const completedEvents = useProfile((store) => store.profile.events);
  const challengeProgress = useProfile((store) => store.profile.challenges);
  const completedRivals = useProfile((store) => store.profile.rivals);
  const unlocked = useProfile((store) => store.profile.unlocked);
  const markSeen = useProfile((store) => store.markCampaignSeen);
  const claimReward = useProfile((store) => store.claimCampaignReward);

  useEffect(() => {
    function changePage() {
      setRoute(currentRoute());
      window.scrollTo(0, 0);
    }
    window.addEventListener('hashchange', changePage);
    return () => window.removeEventListener('hashchange', changePage);
  }, []);

  function inspect(id: ShipModel) {
    setSelected(id);
    location.hash = 'collection';
  }

  const { page } = route;
  const describedEvent = page === 'events' ? route.event ?? route.featuredEvent ?? COLLECTION_EVENTS[0] : undefined;
  const describedRival = page === 'rivals' ? route.rival ?? route.featuredRival ?? RIVALS[0] : undefined;
  const mission = route.mission && missionAvailable(progress, route.mission.id) ? route.mission : undefined;
  const showReward = route.reward && progress.cleared.includes(route.reward) ? route.reward : undefined;
  const isWorkshop = page === 'workshop';
  const isExpanded = page === 'expanded' || page === 'shipyard';
  const network = page === 'friends' || page === 'online' ? page : undefined;
  const isShowcase = page === 'showcase' || page === 'crew-profile';
  const activeNav = isExpanded || network || page === 'captain' || page === 'crew' || isShowcase ? 'battle'
    : page === 'bottles' ? 'collection'
    : page === 'expeditions' || page === 'events' || page === 'challenges' || page === 'assignments' || page === 'rivals' ? 'campaign' : page;
  const [backPage, backLabel] = mission || showReward ? ['campaign', 'К карте']
    : page === 'expeditions' ? route.expedition && route.leg ? [`expeditions/${route.expedition.id}`, 'Экспедиции'] : ['campaign', 'Кампания']
    : page === 'events' ? route.event ? [`events/featured/${route.event.id}`, 'События'] : ['campaign', 'Кампания']
    : page === 'challenges' ? route.challenge ? ['challenges', 'Испытания'] : ['campaign', 'Кампания']
    : page === 'assignments' ? ['campaign', 'Кампания']
    : page === 'rivals' ? route.rival ? [`rivals/featured/${route.rival.id}`, 'Капитаны'] : ['campaign', 'Кампания']
    : page === 'bottles' ? ['collection', 'Коллекция']
    : isShowcase ? ['crew', 'Друзья']
    : page === 'captain' || page === 'crew' ? ['online', 'Сетевой бой'] : ['workshop', 'Мастерская'];

  return <div className={isWorkshop ? 'app-layout stage-layout' : 'app-layout'}>
    <button type="button" className="button skip-content" onClick={() => mainContent.current?.focus()}>К содержимому</button>
    {!isWorkshop && <header className="app-header">
      <a href={'#' + backPage} className="back-link">
        <ChevronLeft size={18} aria-hidden="true" /> {backLabel}
      </a>
      <Anchor className="header-mark" size={23} aria-hidden="true" strokeWidth={1.4} />
      <button type="button" className="icon-button" onClick={() => setRules(true)} aria-label="Правила боя"><CircleHelp size={20} /></button>
    </header>}

    <main className="page-content" id="content" tabIndex={-1} ref={mainContent}>
      {isWorkshop && <Workshop inspect={inspect} openRules={() => setRules(true)} />}
      {(page === 'battle' || page === 'expanded' || mission) && <Battle key={mission?.id ?? page} expanded={isExpanded} mission={mission}
        onCollection={() => { location.hash = 'collection'; }} />}
      {network && <FriendsRoom inviteCode={route.inviteCode} matchmaking={network === 'online'} />}
      {page === 'captain' && <CaptainLog />}
      {page === 'crew' && <CrewScreen />}
      {isShowcase && <ShowcaseScreen key={route.captainCode ?? 'own'} code={route.captainCode} />}
      {page === 'campaign' && !mission && <Campaign key={showReward ?? 'map'} progress={progress} unlocked={unlocked} showReward={showReward}
        onSeen={markSeen} onClaim={claimReward} onInspect={inspect}
        onStart={(id) => { location.hash = `campaign/battle/${id}`; }} />}
      {page === 'expeditions' && (route.expedition && route.leg
        ? <VoyageBattle key={route.expedition.id + '/' + route.leg.id} route={route.expedition} leg={route.leg} />
        : <Expeditions selection={route.expedition?.id} />)}
      {page === 'challenges' && (route.challenge
        ? <Battle key={route.challenge.id} expanded={false} challenge={route.challenge} />
        : <Challenges progress={challengeProgress} onStart={(id) => { location.hash = `challenges/${id}`; }} />)}
      {page === 'assignments' && <AssignmentsPage />}
      {page === 'rivals' && (route.rival
        ? <Battle key={route.rival.id} expanded rival={route.rival} />
        : <Rivals completed={completedRivals} selected={route.featuredRival?.id}
          onSelect={(id) => { location.hash = `rivals/featured/${id}`; }}
          onStart={(id) => { location.hash = `rivals/${id}`; }} />)}
      {page === 'events' && (route.event
        ? <Battle key={route.event.id} expanded={false} collectionEvent={route.event}
          onCollection={() => { if (route.event) inspect(route.event.reward); }} />
        : <CollectionEvents completed={completedEvents} selected={route.featuredEvent?.id} onInspect={inspect}
          onSelect={(id) => { location.hash = `events/featured/${id}`; }}
          onStart={(id) => { location.hash = `events/${id}`; }} />)}
      {page === 'shipyard' && <Shipyard />}
      {page === 'collection' && <Collection selected={selected} onSelect={setSelected} />}
      {page === 'bottles' && <Bottles onInspect={inspect} />}
      {page === 'settings' && <Settings />}
      {!storageAvailable && <p className="save-warning" role="status">Хранилище браузера недоступно. Изменения действуют до закрытия страницы.</p>}
    </main>

    {!isWorkshop && <nav aria-label="Главная навигация" className="navigation">
      {NAV.map(({ id, label, icon: Icon }) => <a href={'#' + (id === 'battle' && isExpanded ? 'expanded' : id)} key={id}
        className={activeNav === id ? 'nav-link active' : 'nav-link'}
        aria-current={activeNav === id ? 'page' : undefined}>
        <Icon size={20} strokeWidth={1.7} /><span>{label}</span>
      </a>)}
    </nav>}

    {rules && <Rules expanded={isExpanded || Boolean(describedRival)}
      scenario={mission ?? route.leg ?? describedEvent ?? describedRival ?? (page === 'challenges' ? route.challenge ?? CHALLENGES[0] : undefined)}
      turnRule={describedEvent?.turnRule ?? route.leg?.turnRule}
      network={page === 'captain' || page === 'crew' || isShowcase ? 'online' : network} onClose={() => setRules(false)} />}
  </div>;
}

function AssignmentsPage() {
  const progress = useProfile((store) => store.profile.assignments);
  const claimAssignments = useProfile((store) => store.claimAssignments);
  const [now, setNow] = useState(() => new Date());
  const [busy, setBusy] = useState(false);
  const [claimed, setClaimed] = useState(0);

  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = window.setInterval(update, 30_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  async function claim() {
    if (busy) return;
    setBusy(true);
    try {
      setClaimed(await claimAssignments());
    } finally {
      setBusy(false);
    }
  }

  return <Assignments entries={assignmentsView(progress, now)} unclaimed={progress.unclaimed}
    claimed={claimed} busy={busy} onClaim={() => { void claim(); }} />;
}

function Expeditions({ selection }: { selection?: ExpeditionId }) {
  const progress = useProfile((store) => store.profile.expeditions);
  const depart = useProfile((store) => store.departExpedition);
  const [pending, setPending] = useState(false);

  async function open(id: ExpeditionId) {
    const currentHash = location.hash;
    setPending(true);
    try {
      const ticket = await depart(id);
      const leg = ticket && findExpedition(id)?.legs[ticket.leg];
      if (leg && location.hash === currentHash) location.hash = `expeditions/${id}/${leg.id}`;
    } finally {
      setPending(false);
    }
  }

  return <ExpeditionMap progress={progress} selected={selection} pending={pending} onDepart={(id) => void open(id)}
    onSelect={(id) => { location.hash = `expeditions/${id}`; }} />;
}

function VoyageBattle({ route, leg }: { route: Expedition; leg: ExpeditionLeg }) {
  const [ticket] = useState(() => {
    const active = useProfile.getState().profile.expeditions.active;
    return active?.id === route.id && route.legs[active.leg]?.id === leg.id ? active : undefined;
  });
  if (!ticket) return <Expeditions selection={route.id} />;
  return <Battle expanded={false} expedition={{ leg, ticket }} />;
}

function Bottles({ onInspect }: { onInspect: (id: ShipModel) => void }) {
  const economy = useProfile((store) => store.profile.economy);
  const motion = useProfile((store) => store.profile.settings.motion);
  const openBottle = useProfile((store) => store.openBottle);
  const sound = useProfile((store) => store.profile.settings.sound);
  return <BottleWorkshop economy={economy} motion={motion} onInspect={onInspect} onOpen={async () => {
    if (sound) primeAudio();
    const entry = await openBottle();
    if (entry && useProfile.getState().profile.settings.sound) playBottleReveal();
    return entry;
  }} />;
}

function Shipyard() {
  const { unlocked, loadout } = useProfile((store) => store.profile);
  const setLoadout = useProfile((store) => store.setLoadout);
  return <FleetSetup owned={unlocked} loadout={loadout}
    onApply={(draft) => { void setLoadout(draft).then(() => { location.hash = 'expanded'; }); }}
    onCancel={() => { location.hash = 'expanded'; }} />;
}

function Rules({ expanded, scenario, turnRule, network, onClose }: {
  expanded: boolean; scenario?: { title: string; size: number; shotLimit?: number }; turnRule?: Match['turnRule'];
  network?: 'friends' | 'online'; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => element.close();
  }, []);

  return <dialog ref={dialog} className="rules-dialog" aria-labelledby="rules-title"
    onCancel={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <ShipWheel className="rules-mark" size={26} aria-hidden="true" />
    <h2 id="rules-title">{scenario?.title ?? (network === 'friends' ? 'Бой с другом' : network === 'online' ? 'Сетевой бой'
      : expanded ? 'Расширенный морской бой' : 'Классический морской бой')}</h2>
    <ol>
      {network ? <>
        <li>{network === 'friends' ? 'Создайте комнату и отправьте другу код.' : 'Выберите правила и начните поиск соперника.'}
          {' '}Матч начнётся, когда оба игрока подтвердят расстановку.</li>
        <li>В классике у каждого 10 кораблей. В расширенном бою выберите по три корабля с одинаковым числом палуб и используйте их способности.</li>
      </> : scenario ? <li>Расставьте флот на поле {scenario.size}×{scenario.size}. Оставьте между кораблями зазор, в том числе по диагонали.</li>
        : expanded ? <li>Выберите три корабля общей длиной от шести до восьми клеток. У соперника столько же палуб.</li>
        : <li>Расставьте 10 кораблей на поле 10×10. Между кораблями оставьте зазор, в том числе по диагонали.</li>}
      {expanded && <li>{!scenario && 'Между кораблями оставьте зазор, в том числе по диагонали. '}
        Каждый корабль может применить способность один раз, пока он на плаву.</li>}
      <li>Выберите клетку в водах соперника. {turnRule ? TURN_RULE_TEXT[turnRule]
        : 'После попадания стреляйте снова. После промаха ходит соперник.'}</li>
      <li>{scenario?.shotLimit ? `Атакуйте флот соперника. Потопите все корабли, сделав не больше ${scenario.shotLimit} выстрелов.`
        : 'Побеждает капитан, который первым потопит весь вражеский флот.'}</li>
    </ol>
    <button type="button" className="button primary" autoFocus onClick={onClose}>Понятно</button>
  </dialog>;
}
