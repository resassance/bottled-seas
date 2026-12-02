import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Anchor, ArrowLeft, ArrowRight, Check, Cloud, Compass, Crosshair, Flame,
  Focus, Plus, Radar, Ship, Sparkles, X,
} from 'lucide-react';
import {
  ABILITIES, ABILITY_INFO, EQUIPMENT_INFO, FLEET_COUNT, FLEET_MAX_DECKS, FLEET_MIN_DECKS,
  fleetLengths, supportsEquipment, validateLoadout, type Equipment, type FleetLoadout,
} from '../game/loadout.ts';
import { SHIP_CATALOG, type ShipModel } from '../render/catalog.ts';
import './fleet-setup.css';

type Props = {
  owned: ShipModel[];
  loadout: FleetLoadout;
  onApply: (loadout: FleetLoadout) => void;
  onCancel: () => void;
};

const shipsById = new Map(SHIP_CATALOG.map((ship) => [ship.id, ship]));
const abilityIcons = { sonar: Radar, barrage: Crosshair, smoke: Cloud, flare: Sparkles, decoy: Focus };
const gearIcons = { none: Anchor, compass: Compass, powder: Flame };
const gear: Equipment[] = ['none', 'compass', 'powder'];

function formationIssue(draft: FleetLoadout, decks: number, owned: readonly ShipModel[]): string | undefined {
  if (draft.ships.length !== FLEET_COUNT) return 'Выберите три разных корабля.';
  if (decks < FLEET_MIN_DECKS) return `Нужно хотя бы ${FLEET_MIN_DECKS} палуб. Возьмите более крупный корабль.`;
  if (decks > FLEET_MAX_DECKS) return `Допустимо до ${FLEET_MAX_DECKS} палуб. Возьмите корабль поменьше.`;
  if (!supportsEquipment(draft.equipment, draft.ships)) return draft.equipment === 'powder'
    ? 'Пороху нужен корабль с двойным залпом.'
    : 'Компасу нужен корабль с сонаром или сигнальной ракетой.';
  if (!draft.ships.every((ship) => owned.includes(ship))) return 'Выберите корабли из своей коллекции.';
}

export function FleetSetup({ owned, loadout, onApply, onCancel }: Props) {
  const [draft, setDraft] = useState<FleetLoadout>(() => ({ ships: [...loadout.ships], equipment: loadout.equipment }));
  const [replacement, setReplacement] = useState<ShipModel>();
  const firstSlot = useRef<HTMLButtonElement>(null);
  const replacementTrigger = useRef<HTMLButtonElement | null>(null);
  const decks = fleetLengths(draft).reduce((sum, length) => sum + length, 0);
  const deckLimit = decks >= FLEET_MIN_DECKS && decks <= FLEET_MAX_DECKS;
  const issue = formationIssue(draft, decks, owned);
  const ready = !replacement && !issue && validateLoadout(draft);
  const available = SHIP_CATALOG.filter(({ id }) => owned.includes(id));

  useEffect(() => {
    if (replacement) firstSlot.current?.focus();
  }, [replacement]);

  function handleSlot(index: number) {
    setDraft((current) => {
      const ships = [...current.ships];
      if (replacement) ships[index] = replacement;
      else ships.splice(index, 1);
      return { ...current, ships };
    });
    setReplacement(undefined);
  }

  function handleShip(id: ShipModel, trigger: HTMLButtonElement) {
    if (draft.ships.includes(id)) {
      handleSlot(draft.ships.indexOf(id));
    } else if (draft.ships.length < FLEET_COUNT) {
      setDraft((current) => ({ ...current, ships: [...current.ships, id] }));
    } else {
      replacementTrigger.current = trigger;
      setReplacement(id);
    }
  }

  function cancelReplacement() {
    setReplacement(undefined);
    replacementTrigger.current?.focus();
  }

  return <form className="fleet-setup" aria-labelledby="fleet-setup-title" onSubmit={(event) => {
    event.preventDefault();
    if (ready) onApply(draft);
  }}>
    <header className="fleet-heading">
      <div>
        <h1 id="fleet-setup-title">Верфь</h1>
        <p>Соберите флот для тактического боя.</p>
      </div>
      <button type="button" className="button ghost fleet-back" onClick={onCancel}>
        <ArrowLeft size={16} aria-hidden="true" /> Назад
      </button>
    </header>

    <section className="fleet-manifest" aria-labelledby="fleet-manifest-title">
      <div className="fleet-manifest-top">
        <h2 id="fleet-manifest-title"><Anchor size={18} aria-hidden="true" /> Флот</h2>
        <dl className="fleet-counts" aria-live="polite">
          <div><dt>Корабли</dt><dd>{draft.ships.length}/{FLEET_COUNT}</dd></div>
          <div className={deckLimit ? '' : 'fleet-constrained'}><dt>Палубы</dt><dd>{decks}<small> · {FLEET_MIN_DECKS}–{FLEET_MAX_DECKS}</small></dd></div>
        </dl>
      </div>
      {replacement && <div className="fleet-swap-prompt">
        <p id="fleet-swap-label" role="status">Кого заменить на «{shipsById.get(replacement)?.name}»?</p>
        <button type="button" className="fleet-cancel-swap" onClick={cancelReplacement}>Отмена</button>
      </div>}
      <div className="fleet-slips" aria-describedby={replacement ? 'fleet-swap-label' : undefined}>
        {Array.from({ length: FLEET_COUNT }, (_, index) => {
          const current = shipsById.get(draft.ships[index]);
          if (!current) return <div key={index} className="fleet-slip empty"><Plus size={18} aria-hidden="true" /> Свободный слот</div>;
          const Icon = abilityIcons[ABILITIES[current.id]];
          return <button key={index} type="button" ref={index === 0 ? firstSlot : undefined}
            className={replacement ? 'fleet-slip replacing' : 'fleet-slip'}
            style={{ '--ship-accent': current.accent } as CSSProperties}
            aria-label={`${replacement ? 'Заменить' : 'Убрать из флота'} «${current.name}»`}
            onClick={() => handleSlot(index)}>
            <span className="fleet-slip-symbol"><Icon size={19} aria-hidden="true" />
              {replacement ? <ArrowRight size={14} aria-hidden="true" /> : <X size={14} aria-hidden="true" />}
            </span>
            <span className="fleet-slip-name">{current.name}</span>
          </button>;
        })}
      </div>
    </section>

    <section className="fleet-hangar" aria-labelledby="fleet-hangar-title">
      <h2 id="fleet-hangar-title">Суда в коллекции</h2>
      <ul className="fleet-ship-list">
        {available.map((ship) => {
          const abilityId = ABILITIES[ship.id];
          const ability = ABILITY_INFO[abilityId];
          const Icon = abilityIcons[abilityId];
          const chosen = draft.ships.includes(ship.id);
          const pending = ship.id === replacement;
          return <li key={ship.id}>
            <button type="button" className="fleet-ship" aria-pressed={chosen}
              data-replacement={pending || undefined} aria-describedby={`fleet-ability-${ship.id}`}
              style={{ '--ship-accent': ship.accent } as CSSProperties}
              onClick={(event) => handleShip(ship.id, event.currentTarget)}>
              <span className="fleet-role-icon"><Icon size={21} aria-hidden="true" /></span>
              <span className="fleet-ship-copy">
                <strong>{ship.name}</strong><span>{ability.role} · {ability.name}</span>
              </span>
              <span className="fleet-ship-utility">
                <span className="fleet-deck-pips" aria-label={`Палуб: ${ship.length}`}>
                  {Array.from({ length: ship.length }, (_, index) => <i key={index} aria-hidden="true" />)}
                </span>
                {chosen ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
              </span>
            </button>
            <p id={`fleet-ability-${ship.id}`} className="fleet-ability-detail">{ability.description}</p>
          </li>;
        })}
      </ul>
    </section>

    <fieldset className="fleet-equipment">
      <legend>Снаряжение</legend>
      {gear.map((value) => {
        const info = EQUIPMENT_INFO[value];
        const Icon = gearIcons[value];
        return <label key={value} className="fleet-gear" data-chosen={draft.equipment === value || undefined}>
          <input name="fleet-equipment" type="radio" value={value} checked={draft.equipment === value}
            onChange={() => setDraft((current) => ({ ...current, equipment: value }))} />
          <span className="fleet-gear-icon"><Icon size={19} aria-hidden="true" /></span>
          <span className="fleet-gear-copy"><strong>{info.name}</strong><small>{info.description}</small></span>
        </label>;
      })}
    </fieldset>

    <div className="fleet-confirm">
      {issue && <p role="status">{issue}</p>}
      <button type="submit" className="button primary" disabled={!ready}>
        <Ship size={19} aria-hidden="true" /> Сохранить флот <ArrowRight size={17} className="fleet-confirm-arrow" aria-hidden="true" />
      </button>
    </div>
  </form>;
}
