import type { CardConfig, Hass } from "../types";

function available(hass: Hass, id: string) {
  const state = hass.states[id];
  return state && !["unavailable", "unknown"].includes(state.state)
    ? state
    : undefined;
}

export function group(hass: Hass, target: string) {
  const targetState = available(hass, target);
  const rawMembers = hass.states[target]?.attributes.group_members;
  const candidateCoordinator = rawMembers?.[0] || target;
  const candidateList = hass.states[candidateCoordinator]?.attributes.group_members;
  // Ignore stale group_members on an offline speaker if the coordinator no longer lists it.
  const targetStillGrouped =
    !!targetState ||
    candidateCoordinator === target ||
    (!!available(hass, candidateCoordinator) &&
      !!candidateList?.includes(target));
  const members = targetStillGrouped ? rawMembers : undefined;
  const coordinator = members?.[0] || target;
  const list = targetStillGrouped
    ? hass.states[coordinator]?.attributes.group_members
    : undefined;
  const ids = Array.from(
    new Set(list?.length ? list : members?.length ? members : [target]),
  );
  const active = ids.flatMap((id) => {
    const state = available(hass, id);
    return state ? [{ id, attributes: state.attributes }] : [];
  });
  const levels = active.flatMap(({ id, attributes }) => {
    const level = attributes.volume_level;
    return typeof level === "number" && Number.isFinite(level)
      ? [{ id, level }]
      : [];
  });
  const average =
    levels.reduce((total, m) => total + m.level, 0) / (levels.length || 1);
  const muted =
    active.length > 0 &&
    active.every(
      (state) =>
        state.attributes.is_volume_muted === true ||
        (typeof state.attributes.volume_level === "number" &&
          state.attributes.volume_level <= 0.001),
    );
  return { coordinator, ids, levels, average, muted };
}
export function coordinatorRoom(
  hass: Hass,
  config: CardConfig,
  target: string,
) {
  const { coordinator } = group(hass, target);
  const room = config.speakers.find((s) => s.entity_id === coordinator);
  if (!room)
    throw Error(`Add the group coordinator ${coordinator} to speakers.`);
  return room;
}
export function command(
  hass: Hass,
  target: string,
  action: string,
  data: Record<string, unknown> = {},
) {
  return hass.callService("media_player", action, {
    entity_id: group(hass, target).coordinator,
    ...data,
  });
}
export function toggleGroup(hass: Hass, target: string, id: string) {
  const { ids } = group(hass, target);
  if (ids.includes(id)) {
    if (ids.length <= 1) return Promise.resolve();
    return hass.callService("media_player", "unjoin", { entity_id: id });
  }
  return command(hass, target, "join", { group_members: [id] });
}
export function setVolume(hass: Hass, id: string, level: number) {
  return hass.callService("media_player", "volume_set", {
    entity_id: id,
    volume_level: Math.max(0, Math.min(1, level)),
  });
}
export function setGroupVolume(hass: Hass, target: string, value: number) {
  const { levels, average } = group(hass, target);
  const delta = value - average;
  return Promise.all(
    levels.map(({ id, level }) => setVolume(hass, id, level + delta)),
  );
}
export function setMute(
  hass: Hass,
  entityId: string | string[],
  muted: boolean,
) {
  if (Array.isArray(entityId)) {
    entityId = entityId.filter((id) => available(hass, id));
    if (!entityId.length) return Promise.resolve();
  }
  return hass.callService("media_player", "volume_mute", {
    entity_id: entityId,
    is_volume_muted: muted,
  });
}
export function groupAll(hass: Hass, target: string, speakerIds: string[]) {
  const { ids } = group(hass, target);
  const current = new Set(ids);
  const toJoin = Array.from(
    new Set(
      speakerIds.filter((id) => !current.has(id) && available(hass, id)),
    ),
  );
  if (!toJoin.length) return Promise.resolve();
  return command(hass, target, "join", { group_members: toJoin });
}
export function unjoinAll(hass: Hass, target: string) {
  const { coordinator, ids } = group(hass, target);
  const others = ids.filter((id) => id !== coordinator && available(hass, id));
  if (!others.length) return Promise.resolve();
  return Promise.all(
    others.map((entity_id) =>
      hass.callService("media_player", "unjoin", { entity_id }),
    ),
  );
}
const MAX_SLEEP_SECONDS = 7200;
export function setSleepTimer(
  hass: Hass,
  target: string,
  seconds: number | null,
) {
  const { coordinator } = group(hass, target);
  const rounded =
    seconds !== null && Number.isFinite(seconds) ? Math.round(seconds) : 0;
  if (rounded <= 0) {
    return hass.callService("sonos", "clear_sleep_timer", {
      entity_id: coordinator,
    });
  }
  return hass.callService("sonos", "set_sleep_timer", {
    entity_id: coordinator,
    sleep_time: Math.min(MAX_SLEEP_SECONDS, rounded),
  });
}
