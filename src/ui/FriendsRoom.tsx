import { useEffect, useState } from 'react';
import { deckCount } from '../game/loadout.ts';
import type { RoomSession } from '../online/protocol.ts';
import { useProfile } from '../profile.ts';
import { Battle } from './Battle.tsx';
import { FleetSetup } from './FleetSetup.tsx';
import { FriendsLobby } from './FriendsLobby.tsx';
import { MatchmakingLobby } from './MatchmakingLobby.tsx';
import { useMatchmaking } from './useMatchmaking.ts';
import { useRoom } from './useRoom.ts';

function Search({ decks, onMatch, roomError }: { decks: number; onMatch: (session: RoomSession) => void; roomError?: string }) {
  const { search, cancel, searchDecks, ...state } = useMatchmaking(onMatch);
  return <MatchmakingLobby {...state} decks={searchDecks ?? decks} error={state.error ?? (state.status === 'idle' ? roomError : undefined)}
    onSearch={(mode) => search(mode === 'classic' ? { mode } : { mode, decks })} onCancel={cancel} />;
}

export function FriendsRoom({ inviteCode, matchmaking }: { inviteCode?: string; matchmaking?: boolean }) {
  const { room, send, acceptSession, ...lobby } = useRoom();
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

  if (matchmaking && !room && !lobby.restoring && !lobby.busy) {
    return <Search decks={deckCount(loadout)} onMatch={acceptSession} roomError={lobby.error} />;
  }

  return <FriendsLobby {...lobby} room={room} inviteCode={inviteCode}
    onReaction={(reaction) => send({ kind: 'reaction', round, reaction })} onLeave={() => {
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
