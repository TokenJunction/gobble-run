// Boss gates: the cook behind each one, and the duel that decides it.
//
// A duel is a stagger loop in the shape of the run it interrupts. The boss telegraphs one attack at a
// time; the player answers it (parry a cleave, move or burn out of a charge); every third answer
// staggers him, and a staggered boss is the only thing a gobble can hurt. Three rounds of that breaks
// the Butcher's Block, four break the Baster, five break Silas. Nothing here touches the DOM: the duel
// is a state machine with timers, so it can be simulated headlessly as well as played.

import * as THREE from '../vendor/three.module.min.js';
import { BOSSES } from './storyMap.js';
import { solid } from './palette.js';

const INTRO = 1.6;

export class BossDuel {
  constructor() {
    this.active = false;
    this.index = 0;
    this.def = BOSSES[0];
    this.hp = 0;
    this.maxHp = 0;
    this.phase = 1;
    this.state = 'idle';
    this.timer = 0;
    this.cool = 0;
    this.attack = null;
    this.warnMax = 1;
    this.staggerCount = 0;
    this.attackIndex = 0;
    this.gobbleDamage = 1;
    this.staggerBonus = 0;
    this.warnScale = 1;
  }

  begin(index, options = {}) {
    this.index = index;
    this.def = BOSSES[index];
    this.active = true;
    this.hp = this.def.hp;
    this.maxHp = this.def.hp;
    this.phase = 1;
    this.state = 'intro';
    // A gate opens on a caption card, so its freeze is longer than the old telegraph-only beat.
    this.timer = options.intro ?? INTRO;
    this.cool = 0;
    this.attack = null;
    this.warnMax = this.def.warn;
    this.staggerCount = 0;
    this.attackIndex = 0;
    this.gobbleDamage = options.gobbleDamage ?? 1;
    this.staggerBonus = options.staggerBonus ?? 0;
    this.warnScale = options.warnScale ?? 1;
  }

  end() {
    this.active = false;
    this.state = 'idle';
    this.attack = null;
    this.timer = 0;
  }

  /** 0→1 through the wind-up, for the ring on the ground and the HUD bar. */
  get telegraph() {
    if (this.state !== 'windup' || this.warnMax <= 0) return 0;
    return Math.max(0, Math.min(1, 1 - this.timer / this.warnMax));
  }

  get answer() {
    if (this.attack === 'charge') return 'MOVE / BURN';
    return 'PARRY';
  }

  get staggered() {
    return this.state === 'stagger';
  }

  /**
   * One frame of the fight. `ctx.guarded` is true while the player's parry window is open,
   * `ctx.dodging` while the dash is burning, and `ctx.x` is where Kip is standing across the lane.
   */
  update(dt, ctx) {
    const events = [];
    if (!this.active) return events;

    if (this.state === 'intro') {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.state = 'ready';
        this.cool = 0.8;
        events.push('ready');
      }
      return events;
    }

    if (this.state === 'won' || this.state === 'stagger') {
      if (this.state === 'stagger') {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.state = 'ready';
          this.cool = 0.9;
          events.push('recover');
        }
      }
      return events;
    }

    if (this.state === 'windup') {
      this.timer -= dt;
      if (this.timer > 0) return events;
      const dodged = !!ctx.dodging || Math.abs(ctx.x - (ctx.bossX ?? 0)) > 3.0;
      const guarded = !!ctx.guarded && this.attack === 'cleave';
      this.attack = null;

      if (guarded || dodged) {
        this.staggerCount += 1;
        events.push(guarded ? 'defended' : 'dodged');
        if (this.staggerCount >= this.def.staggerNeed) {
          this.staggerCount = 0;
          this.state = 'stagger';
          this.timer = this.def.staggerTime + this.staggerBonus;
          events.push('stagger');
        } else {
          this.state = 'ready';
          this.cool = this.def.cooldown;
        }
      } else {
        // A miss breaks the read: the count starts again, so a clean fight has to be clean.
        this.staggerCount = 0;
        this.state = 'ready';
        this.cool = this.def.cooldown * 0.7;
        events.push('hit');
      }
      return events;
    }

    // Ready: count down, then put the next attack on the board.
    this.cool -= dt;
    if (this.cool > 0) return events;
    this.attack = this.def.attacks[this.attackIndex % this.def.attacks.length];
    this.attackIndex += 1;
    const speed = this.phase === 1 ? 1 : this.phase === 2 ? 0.82 : 0.7;
    this.warnMax = this.def.warn * speed * this.warnScale;
    this.timer = this.warnMax;
    this.state = 'windup';
    events.push('windup');
    return events;
  }

  /**
   * One gobble into an open cook. The opening closes behind it: a stagger is one clean hit, not a
   * mash, so the Butcher's three health is three reads, not one lucky window.
   */
  gobble() {
    if (this.state !== 'stagger' || this.hp <= 0) return 0;
    const damage = Math.min(this.hp, this.gobbleDamage);
    this.hp -= damage;
    this.attack = null;
    if (this.hp <= 0) {
      this.state = 'won';
      return damage;
    }
    if (this.phase === 1 && this.hp <= this.maxHp * 0.5) this.phase = 2;
    if (this.phase === 2 && this.hp <= this.maxHp * 0.25) this.phase = 3;
    this.state = 'ready';
    this.cool = this.def.cooldown;
    return damage;
  }

  get defeated() {
    return this.state === 'won';
  }
}

/**
 * Three cooks, one rig: the apron colour, the hat, the weapon and the build are what tell them apart,
 * which is enough to read a silhouette in a dark field. Everything is primitives, so a boss costs no
 * assets and no network.
 */
export function createBossRig(atlas) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // A touch of self-light on the skin and the whites: a dusk key light leaves the face a dark ball,
  // and a cook whose face cannot be found is not a boss, he is a bollard.
  const skin = solid(0xd9a074, { roughness: 0.85, emissive: 0x2a1509, emissiveIntensity: 0.7 });
  const dark = solid(0x2a2a33, { roughness: 0.9, emissive: 0x0a0a10, emissiveIntensity: 0.6 });
  // The blade and the ladle are the read of the fight, so they keep a little light of their own: a
  // metal that only reflects a dusk sky disappears on a dark field.
  const iron = new THREE.MeshStandardMaterial({
    color: 0xdde3ec,
    metalness: 0.2,
    roughness: 0.3,
    emissive: 0x2b3038,
    emissiveIntensity: 0.55,
  });
  const jacket = new THREE.MeshStandardMaterial({ color: 0xb3342a, roughness: 0.78 });
  // Plain cloth, no atlas swatch: the tiled patch tinted the apron green and turned the cook's whole
  // middle into a smear of the wrong colour.
  const apron = new THREE.MeshStandardMaterial({ color: 0xf0e6d2, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.62, 1.0, 6, 14), jacket);
  torso.position.y = 1.75;
  torso.castShadow = true;
  body.add(torso);

  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 0.6), jacket);
  shoulders.position.y = 2.28;
  shoulders.castShadow = true;
  body.add(shoulders);

  // A belly panel, not a beach ball: at 0.58 it swelled past the shoulders and swallowed both arms
  // from the duel camera.
  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.44, 16, 14), apron);
  belly.position.set(0, 1.42, 0.24);
  belly.scale.set(1.0, 1.05, 0.6);
  belly.castShadow = true;
  body.add(belly);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 16), skin);
  head.position.y = 2.75;
  head.castShadow = true;
  body.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), solid(0xc98a5e, { roughness: 0.8 }));
  nose.position.set(0, 2.7, 0.34);
  body.add(nose);

  const moustache = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.09, 0.1), solid(0x3a2a1e, { roughness: 0.9 }));
  moustache.position.set(0, 2.6, 0.32);
  body.add(moustache);

  // The hat: a band and a puff, scaled per boss.
  const hat = new THREE.Group();
  hat.position.set(0, 3.05, 0);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 16), solid(0xf6efe2, { roughness: 0.85, emissive: 0x3a352c, emissiveIntensity: 0.5 }));
  hat.add(band);
  const puff = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 14), solid(0xfbf6ea, { roughness: 0.9, emissive: 0x403a30, emissiveIntensity: 0.45 }));
  puff.position.y = 0.36;
  puff.castShadow = true;
  hat.add(puff);
  body.add(hat);

  // Silas fights in the pilgrim hat. It does not fit him, and he is very proud of it.
  const pilgrim = new THREE.Group();
  pilgrim.position.set(0, 3.26, 0);
  pilgrim.rotation.z = 0.1;
  const brim = new THREE.Mesh(
    new THREE.CylinderGeometry(0.52, 0.52, 0.06, 20),
    solid(0x24170f, { roughness: 0.92 }),
  );
  brim.castShadow = true;
  pilgrim.add(brim);
  const pCrown = new THREE.Mesh(
    new THREE.CylinderGeometry(0.3, 0.36, 0.44, 16),
    solid(0x2c1c12, { roughness: 0.9 }),
  );
  pCrown.position.y = 0.25;
  pCrown.castShadow = true;
  pilgrim.add(pCrown);
  const pBuckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.13, 0.03),
    solid(0xe8b45a, { metalness: 0.7, roughness: 0.3 }),
  );
  pBuckle.position.set(0, 0.11, 0.36);
  pilgrim.add(pBuckle);
  pilgrim.visible = false;
  body.add(pilgrim);

  // A butcher's ear guard, worn by the second and third cooks.
  const guard = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.2, 16, 1, true), iron);
  guard.position.y = 2.76;
  guard.visible = false;
  body.add(guard);

  const arms = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.66, 2.24, 0);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.68, 4, 10), jacket);
    arm.position.y = -0.4;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skin);
    hand.position.y = -0.82;
    pivot.add(hand);
    body.add(pivot);
    return pivot;
  });

  // Weapon: a cleaver for the first and third, a ladle for the Baster.
  const cleaver = new THREE.Group();
  cleaver.position.set(0, -0.86, 0.08);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.05), iron);
  blade.position.set(0.08, -0.16, 0);
  blade.castShadow = true;
  cleaver.add(blade);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.4, 8), solid(0x2f1c12, { roughness: 0.9 }));
  grip.position.set(-0.24, 0.18, 0);
  grip.rotation.z = 0.4;
  cleaver.add(grip);
  arms[1].add(cleaver);

  const ladle = new THREE.Group();
  ladle.position.set(0, -0.9, 0.05);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), iron);
  ladle.add(shaft);
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), iron);
  cup.position.y = -0.6;
  cup.rotation.x = Math.PI;
  cup.castShadow = true;
  ladle.add(cup);
  arms[1].add(ladle);

  const legs = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.26, 1.12, 0);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.66, 4, 8), dark);
    leg.position.y = -0.42;
    pivot.add(leg);
    body.add(pivot);
    return pivot;
  });

  let clock = 0;
  let arm = 0;
  let lean = 0;

  const LOOKS = [
    { jacket: 0x8a5a2a, apron: 0xe8d8b8, hat: 0.86, guard: false, weapon: 'cleaver', scale: 1.24 },
    { jacket: 0x3a4a6a, apron: 0xf2efe4, hat: 1.02, guard: true, weapon: 'ladle', scale: 1.3 },
    { jacket: 0xb3342a, apron: 0xf0e6d2, hat: 1.12, guard: false, weapon: 'cleaver', scale: 1.44 },
  ];

  function configure(index) {
    const look = LOOKS[index] ?? LOOKS[0];
    jacket.color.setHex(look.jacket);
    apron.color.setHex(look.apron);
    hat.scale.setScalar(look.hat);
    // Only Silas wears the pilgrim hat; the other two keep their toques.
    hat.visible = index !== 2;
    pilgrim.visible = index === 2;
    guard.visible = look.guard;
    cleaver.visible = look.weapon === 'cleaver';
    ladle.visible = look.weapon === 'ladle';
    root.scale.setScalar(look.scale);
    body.rotation.set(0, 0, 0);
    arm = 0;
    lean = 0;
  }

  /**
   * Poses the cook from the duel state: breathing while ready, arm up through the wind-up, a slam on
   * the strike, a wobble while staggered and a fall when beaten.
   */
  function update(delta, state, phase = 1) {
    clock += delta;
    body.position.y = Math.sin(clock * 1.6) * 0.04;

    if (state === 'won') {
      lean += (1.35 - lean) * Math.min(1, delta * 3.2);
      body.rotation.x = lean;
      body.position.y = -0.15;
      arms[0].rotation.x = -0.2;
      arms[1].rotation.x = -0.1;
      return;
    }
    lean += (0 - lean) * Math.min(1, delta * 5);
    body.rotation.x = lean;

    if (state === 'windup') {
      arm += (-2.4 - arm) * Math.min(1, delta * 9);
      arms[1].rotation.x = arm;
      arms[0].rotation.x = -0.9;
      body.rotation.x = -0.08;
    } else if (state === 'stagger') {
      arm += (0.4 - arm) * Math.min(1, delta * 6);
      arms[1].rotation.x = -0.2 + Math.sin(clock * 9) * 0.25;
      arms[0].rotation.x = -0.3 + Math.cos(clock * 8) * 0.25;
      body.rotation.z = Math.sin(clock * 6) * 0.08;
    } else {
      arm += (-0.7 - arm) * Math.min(1, delta * 6);
      arms[1].rotation.x = -0.7 + Math.sin(clock * 1.6) * 0.12;
      arms[0].rotation.x = -0.5 + Math.sin(clock * 1.6 + 1) * 0.12;
      body.rotation.z = 0;
    }

    // A hotter colour in the later phases: the cook gets angrier, not just faster.
    // A little warmth in the jacket at all times, so the cook separates from the ground he stands on
    // once the frame has been washed and inked; a hotter colour in the later phases.
    jacket.emissive.setHex(phase >= 2 ? 0x3a0a04 : 0x180806);
    jacket.emissiveIntensity = phase >= 2 ? 1 : 0.55;
  }

  function reset() {
    root.position.set(0, 0, 0);
    root.visible = false;
    body.rotation.set(0, 0, 0);
    lean = 0;
    arm = 0;
  }

  configure(0);
  reset();

  return { root, configure, update, reset };
}
