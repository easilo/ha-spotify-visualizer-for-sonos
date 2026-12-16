import type { CardConfig, Hass } from "../types";

export function group(hass: Hass, target: string) {
  const members = hass.states[target]?.attributes.group_members;
  const coordinator = members?.[0] || target;
  const list = hass.states[coordinator]?.attributes.group_members;
  const ids = Array.from(
    new Set(list?.length ? list : members?.length ? members : [target]),
  );
  const levels = ids.flatMap((id) => {
    const level = hass.states[id]?.attributes.volume_level;
    return typeof level === "number" && Number.isFinite(level)
      ? [{ id, level }]
      : [];
  });
  const average =
    levels.reduce((total, m) => total + m.level, 0) / (levels.length || 1);
  const states = ids.flatMap((id) => (hass.states[id] ? [hass.states[id]] : []));
  const muted =
    (states.length > 0 &&
      states.every((state) => state.attributes.is_volume_muted === true)) ||
    (levels.length > 0 && average <= 0.001);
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
  if (group(hass, target).ids.includes(id))
    return hass.callService("media_player", "unjoin", { entity_id: id });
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
  return Promise.all(
    levels.map(({ id, level }) =>
      setVolume(hass, id, average ? (level * value) / average : value),
    ),
  );
}
