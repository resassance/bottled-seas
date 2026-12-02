import { useEffect, useState } from 'react';
import { useProfile } from '../profile.ts';
import { Battle } from './Battle.tsx';
import { FleetSetup } from './FleetSetup.tsx';
import { FriendsLobby } from './FriendsLobby.tsx';
import { useRoom } from './useRoom.ts';

export function FriendsRoom({ inviteCode }: { inviteCode?: string }) {
  const { room, send, ...lobby } = useRoom();
  const [editingFleet, setEditingFleet] = useState(false);
  const { unlocked, loadout } = useProfile(store => store.profile);
  const setLoadout = useProfile(store => store.setLoadout);
  const expanded = room?.mode === 'expanded';
  const canEditFleet = expanded && !room?.self.ready && !room?.battle;
  const phase = room?.phase;
  const round = room?.round ?? 0;

  useEffect(() => {
    if (phase === 'battle' || (phase === 'placement' && round > 1)) window.scrollTo(0, 0);
  }, [phase, round]);

  function editFleet(value: boolean) {
    setEditingFleet(value);
    window.scrollTo(0, 0);
  }

  return <FriendsLobby {...lobby} room={room} inviteCode={inviteCode} onLeave={() => {
    setEditingFleet(false);
    lobby.onLeave();
  }}>
    {room && room.phase !== 'closed' && (editingFleet && canEditFleet
      ? <FleetSetup owned={unlocked} loadout={loadout} onCancel={() => editFleet(false)}
        onApply={(draft) => { void setLoadout(draft).then(() => editFleet(false)); }} />
      : <Battle key={`${room.code}:${room.round}`} expanded={expanded} onEditFleet={() => editFleet(true)}
        online={{ room, send, busy: lobby.busy, connected: lobby.connection === 'online' }} />)}
  </FriendsLobby>;
}
