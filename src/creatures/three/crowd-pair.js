// A pair keeps its existing controller, sockets and combat callbacks while the
// scene's single director owns physical state for every pair.
export function pairPhysics(crowd, actorId, runtime) {
  const { director } = crowd;
  const roles = ["rider", "creature"];
  const local = entries => Object.fromEntries(roles
    .filter(role => Object.hasOwn(entries, actorId(role)))
    .map(role => [role, entries[actorId(role)]]));

  return {
    get actors() {
      return new Map(roles.map(role => [role, director.actors.get(actorId(role))])
        .filter(([, actor]) => actor));
    },
    bind(role, binding, options) {
      if (!binding) return false;
      const rider = role === "rider";
      crowd.add(binding, {
        ...options,
        observe: false,
        model: rider ? runtime.model : null,
        collisionRuntime: rider ? runtime.collision : null,
      });
      return true;
    },
    clear(role) {
      if (!crowd.remove(actorId(role))) director.clear(actorId(role));
    },
    fail: (role, error) => director.fail(actorId(role), error),
    applyVisual: role => director.applyVisual(actorId(role)),
    blocking: role => director.blocking(actorId(role)),
    heal: (role, amount) => director.heal(actorId(role), amount),
    impact: (role, event) => director.impact(actorId(role), event),
    impairment: role => director.impairment(actorId(role)),
    observe: (role, dt, world) => director.observe(actorId(role), dt, world),
    requestRecovery: (role, world) => director.requestRecovery(actorId(role), world),
    setHealth: (role, health) => director.setHealth(actorId(role), health),
    serialize() {
      const { version, actors } = director.serialize();
      return { version, actors: local(actors) };
    },
    restoreInjuries(data) {
      director.restoreInjuries({
        ...data,
        actors: Object.fromEntries(Object.entries(data.actors)
          .filter(([role]) => roles.includes(role))
          .map(([role, value]) => [actorId(role), value])),
      });
    },
    report() {
      const { issues, actors } = director.report();
      return { issues: local(issues), actors: local(actors) };
    },
  };
}
