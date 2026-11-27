// Rapier, wired to the run: Kip is a kinematic capsule, the chef's thrown blades are dynamic bodies
// with continuous collision detection so a fast knife cannot tunnel through a bird, and static
// colliders back the lane obstacles. Contact events are the only thing gameplay reads from it, so a
// physics hitch can never desync the rules.

import RAPIER from '../vendor/rapier.es.js';

export async function createPhysics() {
  await RAPIER.init();

  const world = new RAPIER.World({ x: 0, y: -24, z: 0 });
  world.timestep = 1 / 60;

  const events = new RAPIER.EventQueue(true);
  const contacts = [];

  const kipBody = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.78, 0),
  );
  const kipCollider = world.createCollider(
    RAPIER.ColliderDesc.capsule(0.3, 0.4)
      .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
      .setFriction(0.2),
    kipBody,
  );

  const obstacles = [];
  const knives = [];

  /** A fixed cuboid under a lane obstacle, so thrown blades can bounce off the scenery. */
  function addObstacle({ x, y, z, hx, hy, hz }) {
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(x, y, z));
    const collider = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz), body);
    const entry = { body, collider };
    obstacles.push(entry);
    return entry;
  }

  function clearObstacles() {
    obstacles.forEach((entry) => world.removeRigidBody(entry.body));
    obstacles.length = 0;
  }

  /**
   * Throws a blade at Kip: a small dynamic body with CCD on, its velocity aimed at where the bird
   * is rather than where it was, and a little gravity so the arc is readable.
   */
  function throwKnife(from, target, speed = 26) {
    const direction = target.clone().sub(from);
    const distance = Math.max(0.001, direction.length());
    const flight = distance / speed;
    direction.y += 0.5 * 24 * flight * flight * 0.35;
    direction.normalize().multiplyScalar(speed);

    const body = world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(from.x, from.y, from.z)
        .setCcdEnabled(true)
        .setLinearDamping(0.05)
        .setGravityScale(0.35),
    );
    const collider = world.createCollider(
      RAPIER.ColliderDesc.cuboid(0.05, 0.05, 0.42)
        .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS)
        .setRestitution(0.5)
        .setFriction(0.4),
      body,
    );
    body.setLinvel({ x: direction.x, y: direction.y, z: direction.z }, true);
    const entry = { body, collider, alive: true, age: 0, parried: false };
    knives.push(entry);
    return entry;
  }

  function parryKnife(entry, impulse) {
    entry.parried = true;
    entry.body.applyImpulse({ x: impulse.x, y: impulse.y, z: impulse.z }, true);
  }

  function removeKnife(entry) {
    if (!entry.alive) return;
    entry.alive = false;
    world.removeRigidBody(entry.body);
  }

  /**
   * Steps the world once and collects each fresh contact that involves Kip, so the caller decides
   * what a touch means (a blade is a parry or a hit; scenery is scenery).
   */
  function step(delta, kipPosition, kipHalfHeight) {
    contacts.length = 0;
    kipBody.setNextKinematicTranslation({
      x: kipPosition.x,
      y: kipPosition.y + kipHalfHeight,
      z: kipPosition.z,
    });

    const substeps = Math.max(1, Math.min(3, Math.round(delta * 60)));
    for (let index = 0; index < substeps; index += 1) {
      world.step(events);
      events.drainCollisionEvents((a, b, started) => {
        if (!started) return;
        const other = a === kipCollider.handle ? b : b === kipCollider.handle ? a : null;
        if (other === null) return;
        const knife = knives.find((entry) => entry.alive && entry.collider.handle === other);
        contacts.push(knife ? { kind: 'knife', knife } : { kind: 'solid' });
      });
    }

    for (let index = knives.length - 1; index >= 0; index -= 1) {
      const knife = knives[index];
      if (!knife.alive) {
        knives.splice(index, 1);
        continue;
      }
      knife.age += delta;
      if (knife.age > 6) {
        removeKnife(knife);
        knives.splice(index, 1);
      }
    }

    return contacts;
  }

  return {
    RAPIER,
    world,
    kip: { body: kipBody, collider: kipCollider },
    addObstacle,
    clearObstacles,
    throwKnife,
    parryKnife,
    removeKnife,
    step,
    knives,
  };
}
