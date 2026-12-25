// src/game/jetpack.ts
// Zero-dependency Three.js jetpack physics, aerial slam-attack, and thruster VFX module.

import * as THREE from 'three';

// ============================================================================
// 1. State, Types & Tuning Constants
// ============================================================================

export interface JetpackConfig {
  /** Maximum fuel tank capacity. */
  maxFuel: number;
  /** Fuel consumed per second during normal hover/climb. */
  fuelBurnRate: number;
  /** Fuel burn multiplier while boosting (Shift / F). */
  boostFuelBurnMultiplier: number;
  /** Fuel regenerated per second while grounded. */
  fuelRegenRate: number;
  /** Fraction of fuelRegenRate applied while airborne and idle (0 disables mid-air regen). */
  airRegenMultiplier: number;
  /** Fraction of fuelRegenRate applied on ground during overheat cooldown. */
  overheatRegenMultiplier: number;
  /** Minimum fuel required to ignite after stopping or recovering from overheat. */
  minRestartFuel: number;

  /** Upward thrust acceleration (m/s²). */
  thrustAccel: number;
  /** Thrust multiplier when holding both Space and Boost (Shift / F). */
  boostThrustMultiplier: number;
  /** Maximum upward speed during normal thrust (m/s). */
  maxVerticalSpeed: number;
  /** Maximum upward speed during boost thrust (m/s). */
  boostMaxVerticalSpeed: number;
  /** Target horizontal flight speed during normal thrust (m/s). */
  airHorizontalSpeed: number;
  /** Target horizontal flight speed during boost thrust (m/s). */
  boostHorizontalSpeed: number;
  /** Horizontal steering acceleration while thrusting (m/s²). */
  airHorizontalAccel: number;
  /** Horizontal velocity damping when hovering with no directional input. */
  airHorizontalDrag: number;
  /** Extra upward catch multiplier when arresting a downward fall with thrust. */
  fallBrakeMultiplier: number;

  /** Maximum flight height above groundHeight (m). */
  maxAltitude: number;
  /** Distance below maxAltitude over which upward thrust smoothly tapers off (m). */
  altitudeSoftZone: number;
  /** Downward gravity acceleration while airborne (m/s²). Set to 0 if your controller applies gravity elsewhere. */
  gravity: number;
  /** Lockout duration (seconds) after draining fuel completely. */
  overheatCooldown: number;
  /** Delay (seconds) before a Space hold carried over from a jump ignites the jetpack. */
  midAirActivationDelay: number;

  // Slam-attack / aerial plunge tuning
  /** Minimum height above ground required to initiate a slam-attack (m). */
  slamMinHeight: number;
  /** Downward plunge speed during slam-attack (m/s). */
  slamDownSpeed: number;
  /** Base AoE damage on slam impact. */
  slamBaseDamage: number;
  /** Extra damage per meter dropped beyond slamMinHeight. */
  slamBonusDamagePerMeter: number;
  /** Cap on slam AoE damage. */
  slamMaxDamage: number;
  /** Base shockwave radius on slam impact (m). */
  slamBaseRadius: number;
  /** Extra shockwave radius per meter dropped beyond slamMinHeight (m). */
  slamRadiusPerMeter: number;
  /** Cap on slam shockwave radius (m). */
  slamMaxRadius: number;
  /** Brief lockout (seconds) after landing a slam before thrust can re-engage. */
  slamRecoveryTime: number;

  /** Safety cap on delta-time to avoid physics spikes on tab switches (seconds). */
  maxDt: number;
}

export const DEFAULT_JETPACK_CONFIG: Readonly<JetpackConfig> = {
  maxFuel: 100,
  fuelBurnRate: 28,
  boostFuelBurnMultiplier: 1.75,
  fuelRegenRate: 24,
  airRegenMultiplier: 0.2,
  overheatRegenMultiplier: 0.6,
  minRestartFuel: 4,

  thrustAccel: 35,
  boostThrustMultiplier: 1.35,
  maxVerticalSpeed: 11,
  boostMaxVerticalSpeed: 16,
  airHorizontalSpeed: 11,
  boostHorizontalSpeed: 19,
  airHorizontalAccel: 28,
  airHorizontalDrag: 3.5,
  fallBrakeMultiplier: 1.35,

  maxAltitude: 26,
  altitudeSoftZone: 5,
  gravity: 24,
  overheatCooldown: 2.2,
  midAirActivationDelay: 0.15,

  slamMinHeight: 4,
  slamDownSpeed: 36,
  slamBaseDamage: 45,
  slamBonusDamagePerMeter: 5,
  slamMaxDamage: 120,
  slamBaseRadius: 4.0,
  slamRadiusPerMeter: 0.35,
  slamMaxRadius: 8.5,
  slamRecoveryTime: 0.18,

  maxDt: 0.05,
};

export interface JetpackState {
  /** Current raw fuel value in [0, config.maxFuel]. */
  fuel: number;
  /** True while the jetpack is actively generating thrust. */
  isThrusting: boolean;
  /** True while boosting (Shift / F). */
  isBoosting: boolean;
  /** True while locked out after emptying the tank. */
  isOverheated: boolean;
  /** Remaining overheat lockout time (seconds). */
  overheatTimer: number;
  /** Continuous time spent airborne (seconds). */
  airTime: number;
  /** Internal edge tracker for ground transitions. */
  wasGrounded: boolean;
  /** Internal tracker for Space state across takeoff. */
  wasJumpHeld: boolean;
  /** Allows instant re-ignition if Space was released and pressed again mid-air. */
  spaceReleasedInAir: boolean;
  /** True while executing an aerial slam-attack plunge. */
  isSlamming: boolean;
  /** Peak height above ground recorded during the active slam (m). */
  slamStartHeight: number;
  /** Remaining post-slam recovery lockout (seconds). */
  slamRecoveryTimer: number;
  /** Tracked velocity fallback when input.currentVelocity is not supplied. */
  velocity: THREE.Vector3;
}

export interface JetpackInput {
  /** Space key held. */
  thrustHeld: boolean;
  /** Shift or F key held. */
  boostHeld: boolean;
  /** Desired world-space X movement direction in [-1, 1] (diagonal length > 1 is normalized). */
  moveX?: number;
  /** Desired world-space Z movement direction in [-1, 1] (diagonal length > 1 is normalized). */
  moveZ?: number;
  /** Current player Y coordinate in world space (m). */
  altitude: number;
  /** Ground height directly below the player (m). Defaults to 0. */
  groundHeight?: number;
  /** Player's current velocity (read-only; not mutated). Falls back to state.velocity if omitted. */
  currentVelocity?: THREE.Vector3;
  /** True on the single frame the player presses Attack (edge-triggered). */
  attackPressed?: boolean;
}

export interface JetpackSlamImpact {
  /** Computed AoE damage scaled by drop height. */
  damage: number;
  /** Shockwave radius in meters scaled by drop height. */
  radius: number;
  /** Vertical height dropped during the slam (m). */
  heightDropped: number;
  /** Normalized impact intensity in [0.35, 1.0] for screen-shake / VFX scaling. */
  intensity: number;
}

export interface JetpackUpdateResult {
  /** Change in velocity to add to your player controller's velocity this frame. */
  velocityDelta: THREE.Vector3;
  /** True if thrusters are firing this frame. */
  isThrusting: boolean;
  /** True if firing in boost mode (Shift / F). */
  isBoosting: boolean;
  /** True while cooling down from overheat. */
  isOverheated: boolean;
  /** True while plunging downward in a slam-attack. */
  isSlamming: boolean;
  /** Normalized fuel in [0, 1] ready for HUD gauges. */
  fuelNormalized: number;
  /** True on the frame an aerial slam-attack begins. */
  slamTriggered: boolean;
  /** Non-null on the exact landing frame of a slam-attack. */
  slamImpact: JetpackSlamImpact | null;
}

/** Creates a fresh jetpack runtime state filled to maxFuel. */
export function createJetpackState(
  config: Readonly<JetpackConfig> = DEFAULT_JETPACK_CONFIG
): JetpackState {
  return {
    fuel: config.maxFuel,
    isThrusting: false,
    isBoosting: false,
    isOverheated: false,
    overheatTimer: 0,
    airTime: 0,
    wasGrounded: true,
    wasJumpHeld: false,
    spaceReleasedInAir: false,
    isSlamming: false,
    slamStartHeight: 0,
    slamRecoveryTimer: 0,
    velocity: new THREE.Vector3(),
  };
}

/** Resets runtime state (e.g. on respawn, scene reload, or shrine rest). */
export function resetJetpackState(
  state: JetpackState,
  config: Readonly<JetpackConfig> = DEFAULT_JETPACK_CONFIG
): void {
  state.fuel = config.maxFuel;
  state.isThrusting = false;
  state.isBoosting = false;
  state.isOverheated = false;
  state.overheatTimer = 0;
  state.airTime = 0;
  state.wasGrounded = true;
  state.wasJumpHeld = false;
  state.spaceReleasedInAir = false;
  state.isSlamming = false;
  state.slamStartHeight = 0;
  state.slamRecoveryTimer = 0;
  state.velocity.set(0, 0, 0);
}

// ============================================================================
// 2. Smooth Jetpack Physics Update
// ============================================================================

/**
 * Advances jetpack fuel, overheat cooldown, flight physics, and optional
 * aerial slam-attack state. Mutates `state` in place and returns a
 * `velocityDelta` to add to your character velocity.
 */
export function updateJetpack(
  state: JetpackState,
  input: JetpackInput,
  dt: number,
  isGrounded: boolean,
  config: Readonly<JetpackConfig> = DEFAULT_JETPACK_CONFIG,
  outVelocityDelta?: THREE.Vector3
): JetpackUpdateResult {
  const velocityDelta = outVelocityDelta ? outVelocityDelta.set(0, 0, 0) : new THREE.Vector3();
  const safeDt = dt > 0 ? Math.min(dt, config.maxDt) : 0;

  if (safeDt === 0) {
    return {
      velocityDelta,
      isThrusting: state.isThrusting,
      isBoosting: state.isBoosting,
      isOverheated: state.isOverheated,
      isSlamming: state.isSlamming,
      fuelNormalized: normalizeFuel(state.fuel, config.maxFuel),
      slamTriggered: false,
      slamImpact: null,
    };
  }

  const baseVel = input.currentVelocity ?? state.velocity;
  let nextVx = baseVel.x;
  let nextVy = baseVel.y;
  let nextVz = baseVel.z;

  const groundHeight = input.groundHeight ?? 0;
  const heightAboveGround = input.altitude - groundHeight;

  let slamTriggered = false;
  let slamImpact: JetpackSlamImpact | null = null;

  // Tick timers regardless of ground state
  if (state.overheatTimer > 0) {
    state.overheatTimer = Math.max(0, state.overheatTimer - safeDt);
    if (state.overheatTimer === 0) {
      state.isOverheated = false;
    }
  }
  if (state.slamRecoveryTimer > 0) {
    state.slamRecoveryTimer = Math.max(0, state.slamRecoveryTimer - safeDt);
  }

  if (isGrounded) {
    // Resolve aerial slam impact on touchdown
    if (state.isSlamming) {
      const heightDropped = Math.max(state.slamStartHeight, config.slamMinHeight);
      const bonusHeight = heightDropped - config.slamMinHeight;

      slamImpact = {
        damage: Math.min(
          config.slamMaxDamage,
          config.slamBaseDamage + bonusHeight * config.slamBonusDamagePerMeter
        ),
        radius: Math.min(
          config.slamMaxRadius,
          config.slamBaseRadius + bonusHeight * config.slamRadiusPerMeter
        ),
        heightDropped,
        intensity: THREE.MathUtils.clamp(bonusHeight / 14 + 0.35, 0.35, 1.0),
      };

      state.isSlamming = false;
      state.slamStartHeight = 0;
      state.slamRecoveryTimer = config.slamRecoveryTime;

      // Plant the landing heavily
      nextVx *= 0.2;
      nextVz *= 0.2;
      if (nextVy < 0) nextVy = 0;
    } else if (nextVy < 0) {
      nextVy = 0;
    }

    state.isThrusting = false;
    state.isBoosting = false;
    state.airTime = 0;
    state.spaceReleasedInAir = false;

    const regenScale = state.isOverheated ? config.overheatRegenMultiplier : 1;
    state.fuel = Math.min(
      config.maxFuel,
      state.fuel + config.fuelRegenRate * regenScale * safeDt
    );

    state.wasGrounded = true;
    state.wasJumpHeld = input.thrustHeld;
  } else {
    // Track Space release so mid-air taps ignite immediately, while holding
    // Space through a jump waits briefly for the jump arc to clear.
    if (state.wasGrounded && !input.thrustHeld) {
      state.spaceReleasedInAir = true;
    }
    if (!input.thrustHeld) {
      state.spaceReleasedInAir = true;
    }
    state.airTime += safeDt;

    // Optional aerial plunge / slam-attack trigger
    if (
      input.attackPressed === true &&
      !state.isSlamming &&
      heightAboveGround >= config.slamMinHeight
    ) {
      state.isSlamming = true;
      state.slamStartHeight = heightAboveGround;
      state.isThrusting = false;
      state.isBoosting = false;
      slamTriggered = true;

      nextVx *= 0.25;
      nextVz *= 0.25;
      nextVy = Math.min(nextVy, -config.slamDownSpeed);
    }

    if (state.isSlamming) {
      if (heightAboveGround > state.slamStartHeight) {
        state.slamStartHeight = heightAboveGround;
      }
      nextVy = -config.slamDownSpeed;
      const slamDamp = Math.exp(-config.airHorizontalDrag * 3 * safeDt);
      nextVx *= slamDamp;
      nextVz *= slamDamp;
    } else {
      const passedDelay =
        state.spaceReleasedInAir || state.airTime >= config.midAirActivationDelay;
      const wantsNormalThrust = input.thrustHeld && passedDelay;
      // If Boost (Shift/F) is pressed alone mid-air, ignite immediately; if held
      // together with Space during jump takeoff, wait for the same jump grace delay.
      const wantsBoost = input.boostHeld && (!input.thrustHeld || passedDelay);
      const wantsThrust = wantsNormalThrust || wantsBoost;

      const minFuelNeeded = state.isThrusting ? 0.001 : config.minRestartFuel;
      const canIgnite =
        !state.isOverheated && state.slamRecoveryTimer <= 0 && state.fuel >= minFuelNeeded;

      if (wantsThrust && canIgnite) {
        const isBoosting = wantsBoost;
        const burnRate = isBoosting
          ? config.fuelBurnRate * config.boostFuelBurnMultiplier
          : config.fuelBurnRate;
        const burnAmount = burnRate * safeDt;
        const prevFuel = state.fuel;

        state.fuel = Math.max(0, state.fuel - burnAmount);
        // Scale final tick proportionally if tank empties mid-frame
        const burnFraction = burnAmount > 0 ? Math.min(1, prevFuel / burnAmount) : 1;

        if (state.fuel <= 0) {
          state.isOverheated = true;
          state.overheatTimer = config.overheatCooldown;
          state.isThrusting = false;
          state.isBoosting = false;
        } else {
          state.isThrusting = true;
          state.isBoosting = isBoosting;
        }

        // Smooth altitude ceiling taper
        const altitudeRemaining = config.maxAltitude - heightAboveGround;
        const altitudeFactor =
          config.altitudeSoftZone > 0
            ? THREE.MathUtils.clamp(altitudeRemaining / config.altitudeSoftZone, 0, 1)
            : altitudeRemaining > 0
              ? 1
              : 0;

        let thrustPower: number;
        let targetMaxVy: number;

        if (isBoosting) {
          if (input.thrustHeld) {
            thrustPower = config.thrustAccel * config.boostThrustMultiplier;
            targetMaxVy = config.boostMaxVerticalSpeed;
          } else {
            // Boost-only acts as a high-speed horizontal jet dash that holds altitude
            thrustPower = Math.max(config.gravity * 1.05, config.thrustAccel * 0.85);
            targetMaxVy = config.boostMaxVerticalSpeed * 0.45;
          }
        } else {
          thrustPower = config.thrustAccel;
          targetMaxVy = config.maxVerticalSpeed;
        }

        // Extra counter-thrust when arresting a steep downward fall
        if (nextVy < 0) {
          thrustPower *= config.fallBrakeMultiplier;
        }

        nextVy += (thrustPower * altitudeFactor * burnFraction - config.gravity) * safeDt;

        if (altitudeRemaining <= 0 && nextVy > 0) {
          nextVy *= Math.exp(-10 * safeDt);
        } else if (nextVy > targetMaxVy) {
          const ease = 1 - Math.exp(-12 * safeDt);
          nextVy = THREE.MathUtils.lerp(nextVy, targetMaxVy, ease);
        }

        // Smooth horizontal flight control (only applied while thrusting so it
        // never conflicts with your controller's regular jump air steering).
        let mx = input.moveX ?? 0;
        let mz = input.moveZ ?? 0;
        const moveLen = Math.hypot(mx, mz);

        if (moveLen > 1e-4) {
          if (moveLen > 1) {
            mx /= moveLen;
            mz /= moveLen;
          }
          const targetSpeed = isBoosting
            ? config.boostHorizontalSpeed
            : config.airHorizontalSpeed;
          const targetVx = mx * targetSpeed;
          const targetVz = mz * targetSpeed;
          const dx = targetVx - nextVx;
          const dz = targetVz - nextVz;
          const dist = Math.hypot(dx, dz);
          const accel = isBoosting
            ? config.airHorizontalAccel * 1.4
            : config.airHorizontalAccel;
          const maxStep = accel * safeDt;

          if (dist <= maxStep) {
            nextVx = targetVx;
            nextVz = targetVz;
          } else {
            const scale = maxStep / dist;
            nextVx += dx * scale;
            nextVz += dz * scale;
          }
        } else {
          const drag = Math.exp(-config.airHorizontalDrag * safeDt);
          nextVx *= drag;
          nextVz *= drag;
        }
      } else {
        state.isThrusting = false;
        state.isBoosting = false;
        nextVy -= config.gravity * safeDt;

        if (!state.isOverheated && config.airRegenMultiplier > 0) {
          state.fuel = Math.min(
            config.maxFuel,
            state.fuel + config.fuelRegenRate * config.airRegenMultiplier * safeDt
          );
        }
      }
    }

    state.wasGrounded = false;
    state.wasJumpHeld = input.thrustHeld;
  }

  velocityDelta.set(nextVx - baseVel.x, nextVy - baseVel.y, nextVz - baseVel.z);
  state.velocity.set(nextVx, nextVy, nextVz);

  return {
    velocityDelta,
    isThrusting: state.isThrusting,
    isBoosting: state.isBoosting,
    isOverheated: state.isOverheated,
    isSlamming: state.isSlamming,
    fuelNormalized: normalizeFuel(state.fuel, config.maxFuel),
    slamTriggered,
    slamImpact,
  };
}

function normalizeFuel(fuel: number, maxFuel: number): number {
  return maxFuel > 0 ? THREE.MathUtils.clamp(fuel / maxFuel, 0, 1) : 0;
}

// ============================================================================
// 3. Pure Three.js Jetpack VFX Helper
// ============================================================================

export interface JetpackVFXOptions {
  /** Horizontal half-spacing between left and right nozzles (m). */
  nozzleSpacing?: number;
  /** Offset behind the passed origin along -forward (m). */
  packBackOffset?: number;
  /** Vertical offset from the passed origin (m). */
  packUpOffset?: number;
  /** Render small dark-iron nozzle collars at flame anchors. */
  showNozzles?: boolean;
  /** Maximum simultaneous smoke/steam puff instances. */
  maxSmokeParticles?: number;
  /** Maximum simultaneous spark/ember instances. */
  maxSparkParticles?: number;
  /** Normal outer flame color. */
  flameColor?: THREE.ColorRepresentation;
  /** Normal inner core color. */
  flameCoreColor?: THREE.ColorRepresentation;
  /** Boost outer flame color. */
  boostFlameColor?: THREE.ColorRepresentation;
  /** Boost inner core color. */
  boostCoreColor?: THREE.ColorRepresentation;
  /** Slam plunge flame tint. */
  slamFlameColor?: THREE.ColorRepresentation;
}

export interface JetpackVFXUpdateOptions {
  /** Shifts flames and sparks to boost palette and increases plume output. */
  isBoosting?: boolean;
  /** Switches jets to tight crimson plunge streaks. */
  isSlamming?: boolean;
  /** Vents pale steam puffs from nozzles even while idle. */
  isOverheated?: boolean;
  /** Optional world-space character velocity inherited by spawned smoke/sparks. */
  velocity?: THREE.Vector3;
  /** World up axis. Defaults to (0, 1, 0). */
  up?: THREE.Vector3;
}

export interface JetpackVFX {
  /** Root rig group attached to scene (follows origin & forward). */
  readonly group: THREE.Group;
  /** Updates flame cones, smoke/spark instanced pools, and active shockwaves. */
  update(
    dt: number,
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    isThrusting: boolean,
    options?: JetpackVFXUpdateOptions
  ): void;
  /** Triggers an expanding ground shockwave ring + radial ember burst (for slam impacts). */
  triggerShockwave(origin: THREE.Vector3, radius?: number, intensity?: number): void;
  /** Removes all meshes from scene and disposes geometries, materials, and instanced buffers. */
  dispose(): void;
}

interface SmokeParticle {
  alive: boolean;
  age: number;
  maxAge: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  spinX: number;
  spinY: number;
  baseSize: number;
  startColor: THREE.Color;
  endColor: THREE.Color;
}

interface SparkParticle {
  alive: boolean;
  age: number;
  maxAge: number;
  px: number;
  py: number;
  pz: number;
  vx: number;
  vy: number;
  vz: number;
  baseLength: number;
  thickness: number;
  color: THREE.Color;
}

interface NozzleRig {
  anchor: THREE.Group;
  outerFlame: THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>;
  innerFlame: THREE.Mesh<THREE.ConeGeometry, THREE.MeshBasicMaterial>;
}

const DEFAULT_UP = new THREE.Vector3(0, 1, 0);
const DEFAULT_FORWARD = new THREE.Vector3(0, 0, -1);
const SPARK_LOCAL_AXIS = new THREE.Vector3(0, 0, 1);

/**
 * Creates a self-contained Three.js jetpack VFX system with dual flickering
 * thruster flame cones, InstancedMesh smoke & spark pools, and an optional
 * slam-attack shockwave ring.
 *
 * `origin` should be the world-space position of the jetpack mount (or torso center).
 */
export function createJetpackVFX(
  scene: THREE.Scene,
  options: JetpackVFXOptions = {}
): JetpackVFX {
  const nozzleSpacing = options.nozzleSpacing ?? 0.18;
  const packBackOffset = options.packBackOffset ?? 0.1;
  const packUpOffset = options.packUpOffset ?? 0.0;
  const showNozzles = options.showNozzles ?? true;
  const maxSmoke = Math.max(1, options.maxSmokeParticles ?? 120);
  const maxSparks = Math.max(1, options.maxSparkParticles ?? 96);

  const normalFlameColor = new THREE.Color(options.flameColor ?? 0xff5a18);
  const normalCoreColor = new THREE.Color(options.flameCoreColor ?? 0xfff3b0);
  const boostFlameColor = new THREE.Color(options.boostFlameColor ?? 0x1fc4ff);
  const boostCoreColor = new THREE.Color(options.boostCoreColor ?? 0xe8fcff);
  const slamFlameColor = new THREE.Color(options.slamFlameColor ?? 0xff1e3c);

  const smokeWarmStart = new THREE.Color(0xe6cbb0);
  const smokeBoostStart = new THREE.Color(0xbce8ff);
  const smokeCoolEnd = new THREE.Color(0x3a3735);
  const steamStart = new THREE.Color(0xe4e8ec);
  const steamEnd = new THREE.Color(0x7c8288);
  const normalSparkColor = new THREE.Color(0xffb44c);
  const boostSparkColor = new THREE.Color(0x7be6ff);
  const slamSparkColor = new THREE.Color(0xff4a5a);
  const blackColor = new THREE.Color(0x000000);

  // Root rig aligned with character origin & forward
  const rootGroup = new THREE.Group();
  rootGroup.name = 'JetpackVFX';
  scene.add(rootGroup);

  // Shared geometries & materials
  const outerFlameGeo = new THREE.ConeGeometry(0.11, 0.92, 10, 1, true);
  outerFlameGeo.rotateX(Math.PI);
  outerFlameGeo.translate(0, -0.46, 0);

  const innerFlameGeo = new THREE.ConeGeometry(0.056, 0.56, 8, 1, true);
  innerFlameGeo.rotateX(Math.PI);
  innerFlameGeo.translate(0, -0.28, 0);

  const outerFlameMat = new THREE.MeshBasicMaterial({
    color: normalFlameColor,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const innerFlameMat = new THREE.MeshBasicMaterial({
    color: normalCoreColor,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const nozzleGeo = showNozzles ? new THREE.CylinderGeometry(0.068, 0.084, 0.14, 10) : null;
  if (nozzleGeo) nozzleGeo.translate(0, 0.06, 0);
  const nozzleMat = showNozzles
    ? new THREE.MeshStandardMaterial({
        color: 0x24262b,
        metalness: 0.75,
        roughness: 0.35,
      })
    : null;

  const createNozzle = (sideSign: -1 | 1): NozzleRig => {
    const anchor = new THREE.Group();
    anchor.position.set(sideSign * nozzleSpacing, packUpOffset, packBackOffset);
    // Tilt exhaust slightly backward (+Z) and outward (±X)
    anchor.rotation.set(-0.22, 0, sideSign * 0.1);

    if (nozzleGeo && nozzleMat) {
      const collar = new THREE.Mesh(nozzleGeo, nozzleMat);
      anchor.add(collar);
    }

    const outerFlame = new THREE.Mesh(outerFlameGeo, outerFlameMat);
    const innerFlame = new THREE.Mesh(innerFlameGeo, innerFlameMat);
    outerFlame.visible = false;
    innerFlame.visible = false;
    anchor.add(outerFlame, innerFlame);

    rootGroup.add(anchor);
    return { anchor, outerFlame, innerFlame };
  };

  const nozzles: readonly NozzleRig[] = [createNozzle(-1), createNozzle(1)];

  // Instanced smoke pool (world space so trails decouple from character rotation)
  const smokeGeo = new THREE.IcosahedronGeometry(0.16, 0);
  const smokeMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, maxSmoke);
  smokeMesh.name = 'JetpackSmoke';
  smokeMesh.frustumCulled = false;

  // Instanced spark pool (world space)
  const sparkGeo = new THREE.BoxGeometry(0.022, 0.022, 0.16);
  const sparkMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, maxSparks);
  sparkMesh.name = 'JetpackSparks';
  sparkMesh.frustumCulled = false;

  const smokePool: SmokeParticle[] = [];
  const sparkPool: SparkParticle[] = [];

  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);

  for (let i = 0; i < maxSmoke; i++) {
    smokeMesh.setMatrixAt(i, zeroMatrix);
    smokeMesh.setColorAt(i, smokeCoolEnd);
    smokePool.push({
      alive: false,
      age: 0,
      maxAge: 1,
      px: 0,
      py: 0,
      pz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      ry: 0,
      rz: 0,
      spinX: 0,
      spinY: 0,
      baseSize: 1,
      startColor: new THREE.Color(),
      endColor: new THREE.Color(),
    });
  }
  smokeMesh.instanceMatrix.needsUpdate = true;
  if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;
  scene.add(smokeMesh);

  for (let i = 0; i < maxSparks; i++) {
    sparkMesh.setMatrixAt(i, zeroMatrix);
    sparkMesh.setColorAt(i, blackColor);
    sparkPool.push({
      alive: false,
      age: 0,
      maxAge: 1,
      px: 0,
      py: 0,
      pz: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      baseLength: 1,
      thickness: 1,
      color: new THREE.Color(),
    });
  }
  sparkMesh.instanceMatrix.needsUpdate = true;
  if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
  scene.add(sparkMesh);

  // Expanding slam shockwave ring (world space)
  const shockwaveGeo = new THREE.RingGeometry(0.76, 1.0, 40);
  shockwaveGeo.rotateX(-Math.PI / 2);
  const shockwaveMat = new THREE.MeshBasicMaterial({
    color: 0xffa64d,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const shockwaveMesh = new THREE.Mesh(shockwaveGeo, shockwaveMat);
  shockwaveMesh.name = 'JetpackShockwave';
  shockwaveMesh.frustumCulled = false;
  shockwaveMesh.visible = false;
  scene.add(shockwaveMesh);

  // Pre-allocated scratch math objects (zero allocations in update loop)
  const scratchFwd = new THREE.Vector3();
  const scratchUp = new THREE.Vector3();
  const scratchRight = new THREE.Vector3();
  const scratchBack = new THREE.Vector3();
  const scratchBasis = new THREE.Matrix4();
  const scratchPos = new THREE.Vector3();
  const scratchDir = new THREE.Vector3();
  const scratchVec = new THREE.Vector3();
  const scratchScale = new THREE.Vector3();
  const scratchQuat = new THREE.Quaternion();
  const scratchEuler = new THREE.Euler();
  const scratchMatrix = new THREE.Matrix4();
  const scratchColor = new THREE.Color();

  // Simulation state
  let disposed = false;
  let elapsed = 0;
  let flameIntensity = 0;
  let colorBlend = 0; // 0 = normal, 1 = boost
  let slamBlend = 0;
  let smokeCursor = 0;
  let sparkCursor = 0;
  let smokeAccum = 0;
  let sparkAccum = 0;
  let steamAccum = 0;

  let shockwaveActive = false;
  let shockwaveAge = 0;
  const shockwaveMaxAge = 0.45;
  let shockwaveRadius = 6;
  let shockwaveIntensity = 1;

  const spawnSmoke = (
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    baseSize: number,
    startCol: THREE.Color,
    endCol: THREE.Color
  ): void => {
    const p = smokePool[smokeCursor];
    smokeCursor = (smokeCursor + 1) % maxSmoke;
    if (!p) return;

    p.alive = true;
    p.age = 0;
    p.maxAge = maxAge;
    p.px = px;
    p.py = py;
    p.pz = pz;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.rx = Math.random() * Math.PI * 2;
    p.ry = Math.random() * Math.PI * 2;
    p.rz = Math.random() * Math.PI * 2;
    p.spinX = (Math.random() - 0.5) * 4.0;
    p.spinY = (Math.random() - 0.5) * 4.0;
    p.baseSize = baseSize;
    p.startColor.copy(startCol);
    p.endColor.copy(endCol);
  };

  const spawnSpark = (
    px: number,
    py: number,
    pz: number,
    vx: number,
    vy: number,
    vz: number,
    maxAge: number,
    baseLength: number,
    thickness: number,
    col: THREE.Color
  ): void => {
    const p = sparkPool[sparkCursor];
    sparkCursor = (sparkCursor + 1) % maxSparks;
    if (!p) return;

    p.alive = true;
    p.age = 0;
    p.maxAge = maxAge;
    p.px = px;
    p.py = py;
    p.pz = pz;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.baseLength = baseLength;
    p.thickness = thickness;
    p.color.copy(col);
  };

  const alignRoot = (origin: THREE.Vector3, forward: THREE.Vector3, up: THREE.Vector3): void => {
    scratchUp.copy(up);
    if (scratchUp.lengthSq() < 1e-6) {
      scratchUp.copy(DEFAULT_UP);
    } else {
      scratchUp.normalize();
    }

    // Project forward onto plane perpendicular to up so looking up/down
    // does not tilt the pack rigidly into the character mesh.
    scratchFwd.copy(forward).addScaledVector(scratchUp, -forward.dot(scratchUp));
    if (scratchFwd.lengthSq() < 1e-6) {
      scratchFwd.copy(DEFAULT_FORWARD).addScaledVector(scratchUp, -DEFAULT_FORWARD.dot(scratchUp));
      if (scratchFwd.lengthSq() < 1e-6) {
        scratchFwd.set(1, 0, 0);
      }
    }
    scratchFwd.normalize();

    scratchRight.crossVectors(scratchFwd, scratchUp).normalize();
    scratchBack.copy(scratchFwd).negate();

    // Determinant = +1 pure rotation matrix (right, up, back)
    scratchBasis.makeBasis(scratchRight, scratchUp, scratchBack);
    rootGroup.position.copy(origin);
    rootGroup.quaternion.setFromRotationMatrix(scratchBasis);
    rootGroup.updateMatrixWorld(true);
  };

  const update = (
    dt: number,
    origin: THREE.Vector3,
    forward: THREE.Vector3,
    isThrusting: boolean,
    updateOptions?: JetpackVFXUpdateOptions
  ): void => {
    if (disposed) return;

    const upVec = updateOptions?.up ?? DEFAULT_UP;
    alignRoot(origin, forward, upVec);

    const safeDt = dt > 0 ? Math.min(dt, 0.05) : 0;
    if (safeDt === 0) return;

    elapsed += safeDt;

    const isBoosting = updateOptions?.isBoosting === true;
    const isSlamming = updateOptions?.isSlamming === true;
    const isOverheated = updateOptions?.isOverheated === true;
    const inheritVel = updateOptions?.velocity;

    // Smooth flame intensity & color transitions
    const targetIntensity = isOverheated
      ? 0
      : isSlamming
        ? 0.85
        : isThrusting
          ? isBoosting
            ? 1.38
            : 1.0
          : 0;
    const intensityRate = targetIntensity > flameIntensity ? 26 : 16;
    flameIntensity = THREE.MathUtils.lerp(
      flameIntensity,
      targetIntensity,
      1 - Math.exp(-intensityRate * safeDt)
    );

    const paletteRate = 1 - Math.exp(-12 * safeDt);
    colorBlend = THREE.MathUtils.lerp(colorBlend, isBoosting ? 1 : 0, paletteRate);
    slamBlend = THREE.MathUtils.lerp(slamBlend, isSlamming ? 1 : 0, paletteRate);

    outerFlameMat.color
      .copy(normalFlameColor)
      .lerp(boostFlameColor, colorBlend)
      .lerp(slamFlameColor, slamBlend);
    innerFlameMat.color
      .copy(normalCoreColor)
      .lerp(boostCoreColor, colorBlend)
      .lerp(normalCoreColor, slamBlend * 0.5);

    const showFlames = flameIntensity > 0.02;
    outerFlameMat.opacity = Math.min(1, 0.86 * flameIntensity);
    innerFlameMat.opacity = Math.min(1, 0.96 * flameIntensity);

    for (let i = 0; i < nozzles.length; i++) {
      const nozzle = nozzles[i];
      if (!nozzle) continue;

      nozzle.outerFlame.visible = showFlames;
      nozzle.innerFlame.visible = showFlames;

      if (showFlames) {
        const phase = i * 2.13;
        const flicker =
          1 +
          0.16 * Math.sin(elapsed * 47 + phase) +
          0.09 * Math.sin(elapsed * 83 + phase * 1.7);
        const widthPulse = 1 + 0.08 * Math.sin(elapsed * 59 + phase * 0.9);
        const lenScale = flameIntensity * flicker * (isSlamming ? 1.15 : 1);
        const radScale = Math.max(0.45, Math.min(1.25, flameIntensity)) * widthPulse;

        nozzle.outerFlame.scale.set(radScale, lenScale, radScale);
        nozzle.innerFlame.scale.set(
          radScale * 0.95,
          lenScale * (0.9 + 0.1 * Math.sin(elapsed * 95 + phase)),
          radScale * 0.95
        );
      }
    }

    // Spawn thruster smoke & sparks in world space
    const ivx = inheritVel ? inheritVel.x * 0.35 : 0;
    const ivy = inheritVel ? inheritVel.y * 0.25 : 0;
    const ivz = inheritVel ? inheritVel.z * 0.35 : 0;

    if (isThrusting && !isOverheated) {
      const smokeRate = isBoosting ? 58 : 34;
      const sparkRate = isBoosting ? 46 : 24;

      smokeAccum += smokeRate * safeDt;
      while (smokeAccum >= 1) {
        smokeAccum -= 1;
        const nozzle = nozzles[Math.random() < 0.5 ? 0 : 1];
        if (!nozzle) break;

        nozzle.anchor.getWorldPosition(scratchPos);
        scratchDir.set(0, -1, 0).transformDirection(nozzle.anchor.matrixWorld).normalize();
        scratchPos.addScaledVector(scratchDir, 0.14);

        const speed = (isBoosting ? 7.5 : 5.0) + Math.random() * 2.5;
        const spread = isBoosting ? 1.6 : 1.1;

        spawnSmoke(
          scratchPos.x,
          scratchPos.y,
          scratchPos.z,
          scratchDir.x * speed + (Math.random() - 0.5) * spread + ivx,
          scratchDir.y * speed + (Math.random() - 0.5) * spread + ivy,
          scratchDir.z * speed + (Math.random() - 0.5) * spread + ivz,
          0.42 + Math.random() * 0.36,
          (isBoosting ? 0.72 : 0.58) + Math.random() * 0.35,
          isBoosting ? smokeBoostStart : smokeWarmStart,
          smokeCoolEnd
        );
      }

      sparkAccum += sparkRate * safeDt;
      while (sparkAccum >= 1) {
        sparkAccum -= 1;
        const nozzle = nozzles[Math.random() < 0.5 ? 0 : 1];
        if (!nozzle) break;

        nozzle.anchor.getWorldPosition(scratchPos);
        scratchDir.set(0, -1, 0).transformDirection(nozzle.anchor.matrixWorld).normalize();
        scratchPos.addScaledVector(scratchDir, 0.18);

        const speed = (isBoosting ? 13.5 : 9.0) + Math.random() * 5.0;
        const spread = 2.8;

        spawnSpark(
          scratchPos.x,
          scratchPos.y,
          scratchPos.z,
          scratchDir.x * speed + (Math.random() - 0.5) * spread + ivx,
          scratchDir.y * speed + (Math.random() - 0.5) * spread + ivy,
          scratchDir.z * speed + (Math.random() - 0.5) * spread + ivz,
          0.18 + Math.random() * 0.22,
          isBoosting ? 1.45 : 1.05,
          isBoosting ? 1.2 : 0.9,
          isBoosting ? boostSparkColor : normalSparkColor
        );
      }
    } else if (isSlamming) {
      sparkAccum += 40 * safeDt;
      while (sparkAccum >= 1) {
        sparkAccum -= 1;
        const nozzle = nozzles[Math.random() < 0.5 ? 0 : 1];
        if (!nozzle) break;

        nozzle.anchor.getWorldPosition(scratchPos);
        spawnSpark(
          scratchPos.x + (Math.random() - 0.5) * 0.2,
          scratchPos.y,
          scratchPos.z + (Math.random() - 0.5) * 0.2,
          (Math.random() - 0.5) * 3.5 + ivx * 0.5,
          4 + Math.random() * 5,
          (Math.random() - 0.5) * 3.5 + ivz * 0.5,
          0.22 + Math.random() * 0.18,
          1.3,
          1.0,
          slamSparkColor
        );
      }
    } else if (isOverheated) {
      // Diegetic overheat steam vent from nozzles
      steamAccum += 16 * safeDt;
      while (steamAccum >= 1) {
        steamAccum -= 1;
        const nozzle = nozzles[Math.random() < 0.5 ? 0 : 1];
        if (!nozzle) break;

        nozzle.anchor.getWorldPosition(scratchPos);
        spawnSmoke(
          scratchPos.x,
          scratchPos.y,
          scratchPos.z,
          (Math.random() - 0.5) * 1.4 + ivx * 0.5,
          1.4 + Math.random() * 1.8,
          (Math.random() - 0.5) * 1.4 + ivz * 0.5,
          0.45 + Math.random() * 0.3,
          0.48 + Math.random() * 0.25,
          steamStart,
          steamEnd
        );
      }
    }

    // Update smoke particle pool
    let smokeDirty = false;
    const smokeDrag = Math.exp(-3.2 * safeDt);
    for (let i = 0; i < maxSmoke; i++) {
      const p = smokePool[i];
      if (!p || !p.alive) continue;

      smokeDirty = true;
      p.age += safeDt;

      if (p.age >= p.maxAge) {
        p.alive = false;
        smokeMesh.setMatrixAt(i, zeroMatrix);
        continue;
      }

      const t = p.age / p.maxAge;
      p.vx *= smokeDrag;
      p.vy = p.vy * smokeDrag + 2.2 * safeDt; // subtle warm buoyancy
      p.vz *= smokeDrag;

      p.px += p.vx * safeDt;
      p.py += p.vy * safeDt;
      p.pz += p.vz * safeDt;
      p.rx += p.spinX * safeDt;
      p.ry += p.spinY * safeDt;

      // Smooth grow -> expand -> shrink-to-zero silhouette
      const scaleCurve =
        t < 0.2
          ? 0.35 + (t / 0.2) * 0.85
          : t < 0.7
            ? 1.2 + ((t - 0.2) / 0.5) * 0.65
            : 1.85 * Math.pow(1 - (t - 0.7) / 0.3, 1.3);
      const size = p.baseSize * scaleCurve;

      scratchPos.set(p.px, p.py, p.pz);
      scratchEuler.set(p.rx, p.ry, p.rz);
      scratchQuat.setFromEuler(scratchEuler);
      scratchScale.set(size, size, size);
      scratchMatrix.compose(scratchPos, scratchQuat, scratchScale);

      smokeMesh.setMatrixAt(i, scratchMatrix);
      scratchColor.copy(p.startColor).lerp(p.endColor, Math.min(1, t * 1.25));
      smokeMesh.setColorAt(i, scratchColor);
    }

    if (smokeDirty) {
      smokeMesh.instanceMatrix.needsUpdate = true;
      if (smokeMesh.instanceColor) smokeMesh.instanceColor.needsUpdate = true;
    }

    // Update spark particle pool
    let sparkDirty = false;
    const sparkDrag = Math.exp(-2.4 * safeDt);
    for (let i = 0; i < maxSparks; i++) {
      const p = sparkPool[i];
      if (!p || !p.alive) continue;

      sparkDirty = true;
      p.age += safeDt;

      if (p.age >= p.maxAge) {
        p.alive = false;
        sparkMesh.setMatrixAt(i, zeroMatrix);
        sparkMesh.setColorAt(i, blackColor);
        continue;
      }

      const t = p.age / p.maxAge;
      p.vx *= sparkDrag;
      p.vy = p.vy * sparkDrag - 11 * safeDt;
      p.vz *= sparkDrag;

      p.px += p.vx * safeDt;
      p.py += p.vy * safeDt;
      p.pz += p.vz * safeDt;

      const speed = scratchVec.set(p.vx, p.vy, p.vz).length();
      if (speed > 1e-4) {
        scratchVec.divideScalar(speed);
        scratchQuat.setFromUnitVectors(SPARK_LOCAL_AXIS, scratchVec);
      } else {
        scratchQuat.identity();
      }

      const fade = Math.pow(1 - t, 1.5);
      const lengthScale = p.baseLength * THREE.MathUtils.clamp(speed * 0.14, 0.35, 2.2) * (1 - t * 0.45);
      const thick = p.thickness * (1 - t * 0.5);

      scratchPos.set(p.px, p.py, p.pz);
      scratchScale.set(thick, thick, lengthScale);
      scratchMatrix.compose(scratchPos, scratchQuat, scratchScale);

      sparkMesh.setMatrixAt(i, scratchMatrix);
      // With AdditiveBlending, fading color toward black smoothly fades alpha to 0
      scratchColor.copy(p.color).multiplyScalar(fade * 1.4);
      sparkMesh.setColorAt(i, scratchColor);
    }

    if (sparkDirty) {
      sparkMesh.instanceMatrix.needsUpdate = true;
      if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
    }

    // Update shockwave ring animation
    if (shockwaveActive) {
      shockwaveAge += safeDt;
      if (shockwaveAge >= shockwaveMaxAge) {
        shockwaveActive = false;
        shockwaveMesh.visible = false;
      } else {
        const t = shockwaveAge / shockwaveMaxAge;
        const easeOut = 1 - Math.pow(1 - t, 3);
        const currentRadius = Math.max(0.25, shockwaveRadius * easeOut);
        shockwaveMesh.scale.set(currentRadius, 1, currentRadius);
        shockwaveMat.opacity = (1 - t) * (1 - t) * 0.9 * shockwaveIntensity;
      }
    }
  };

  const triggerShockwave = (
    origin: THREE.Vector3,
    radius = 6,
    intensity = 1
  ): void => {
    if (disposed) return;

    shockwaveActive = true;
    shockwaveAge = 0;
    shockwaveRadius = Math.max(1, radius);
    shockwaveIntensity = THREE.MathUtils.clamp(intensity, 0.3, 1.5);
    shockwaveMesh.position.set(origin.x, origin.y + 0.08, origin.z);
    shockwaveMesh.scale.set(0.3, 1, 0.3);
    shockwaveMat.opacity = 0.9 * shockwaveIntensity;
    shockwaveMesh.visible = true;

    // Radial ember + dust burst
    const sparkCount = 22;
    for (let i = 0; i < sparkCount; i++) {
      const angle = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.2;
      const spd = (6 + Math.random() * 6) * shockwaveIntensity;
      spawnSpark(
        origin.x + Math.cos(angle) * 0.4,
        origin.y + 0.15,
        origin.z + Math.sin(angle) * 0.4,
        Math.cos(angle) * spd,
        2.5 + Math.random() * 5.0,
        Math.sin(angle) * spd,
        0.3 + Math.random() * 0.28,
        1.4,
        1.25,
        i % 3 === 0 ? slamSparkColor : normalSparkColor
      );
    }

    const smokeCount = 16;
    for (let i = 0; i < smokeCount; i++) {
      const angle = (i / smokeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const spd = (3.5 + Math.random() * 4.0) * shockwaveIntensity;
      spawnSmoke(
        origin.x + Math.cos(angle) * 0.55,
        origin.y + 0.2,
        origin.z + Math.sin(angle) * 0.55,
        Math.cos(angle) * spd,
        0.6 + Math.random() * 1.4,
        Math.sin(angle) * spd,
        0.5 + Math.random() * 0.35,
        0.95 + Math.random() * 0.5,
        smokeWarmStart,
        smokeCoolEnd
      );
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;

    scene.remove(rootGroup, smokeMesh, sparkMesh, shockwaveMesh);

    outerFlameGeo.dispose();
    innerFlameGeo.dispose();
    outerFlameMat.dispose();
    innerFlameMat.dispose();
    nozzleGeo?.dispose();
    nozzleMat?.dispose();

    smokeGeo.dispose();
    smokeMat.dispose();
    smokeMesh.dispose();

    sparkGeo.dispose();
    sparkMat.dispose();
    sparkMesh.dispose();

    shockwaveGeo.dispose();
    shockwaveMat.dispose();
  };

  return {
    group: rootGroup,
    update,
    triggerShockwave,
    dispose,
  };
}
